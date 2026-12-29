// 后台：管理“哪些网站启用”，并把识别请求转给隐藏的识别页。
// 启用名单 sites 存在 storage.local：{ 来源(协议+主机+端口): { input?, image? } }，
// input / image 是用户手动指定的位置。名单只由本文件和 content.js 的手动指定写入。

const SCRIPT_ID = 'captcha-autofill';
const toPattern = (origin) => { const u = new URL(origin); return `${u.protocol}//${u.hostname}/*`; };
const getSites = async () => (await chrome.storage.local.get('sites')).sites ?? {};

// 名单的读改写与脚本登记必须排队：两次操作交错会互相覆盖，或重复登记报错
let queue = Promise.resolve();
const enqueue = (job) => (queue = queue.then(job, job));

// 让浏览器登记的自动运行脚本与名单一致。插件更新后浏览器会清空登记，所以启动时也要跑。
async function syncScripts() {
  const matches = [];
  for (const pattern of new Set(Object.keys(await getSites()).map(toPattern))) {
    // 用户可能在浏览器设置里收回了权限；带上没权限的地址会让整次登记失败
    if (await chrome.permissions.contains({ origins: [pattern] })) matches.push(pattern);
  }
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  if (matches.length) {
    await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, matches, js: ['content.js'], allFrames: true, runAt: 'document_idle' }]);
  }
}

async function enable(origin, tabId) {
  if (!(await chrome.permissions.contains({ origins: [toPattern(origin)] }))) return { ok: false, reason: 'no_permission' };
  const sites = await getSites();
  sites[origin] ??= {};
  await chrome.storage.local.set({ sites });
  await syncScripts();
  // 当前页面早已打开，自动运行的脚本赶不上，补注入一次
  await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] })
    .catch((e) => console.warn('[captcha-autofill] 当前页注入失败，刷新后生效', e.message));
  console.info('[captcha-autofill] 已启用', origin);
  return { ok: true };
}

async function disable(origin) {
  const sites = await getSites();
  delete sites[origin];
  await chrome.storage.local.set({ sites });
  await syncScripts();
  // 权限不分端口：同一主机还有别的端口启用着就不能收回
  if (!Object.keys(sites).some((o) => toPattern(o) === toPattern(origin))) {
    await chrome.permissions.remove({ origins: [toPattern(origin)] });
  }
  console.info('[captcha-autofill] 已停用', origin);
  return { ok: true };
}

let creating = null;
async function ensureOffscreen() {
  const exists = (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
  // 页面刚出现时还没开始收消息；只要创建仍在进行就必须等它完成，否则首次识别会报“识别页不可用”
  if (creating) return creating;
  if (exists) return;
  // 浏览器只允许一个隐藏页，并发请求必须共用同一次创建
  creating = chrome.offscreen.createDocument({
    url: 'offscreen.html', reasons: ['WORKERS'], justification: '在本机运行验证码识别模型',
  }).finally(() => { creating = null; });
  return creating;
}

async function forward(message) {
  for (let attempt = 1; ; attempt++) {
    try {
      await ensureOffscreen();
      return await chrome.runtime.sendMessage({ ...message, target: 'offscreen' });
    } catch (e) {
      // 识别页可能恰好闲置关闭，重建一次即可；识别没有副作用，重试安全
      if (attempt === 2) { console.error('[captcha-autofill] 识别页不可用', e.message); return { ok: false, reason: 'model_load_failed' }; }
    }
  }
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.target !== 'background') return false;
  const jobs = {
    recognize: () => forward(message),
    enable: () => enqueue(() => enable(message.origin, message.tabId)),
    disable: () => enqueue(() => disable(message.origin)),
  };
  jobs[message.type]().then(reply, (e) => {
    console.error('[captcha-autofill] 操作失败', message.type, e);
    reply({ ok: false, reason: 'internal_error' });
  });
  return true;
});

// 弹出授权框时插件小窗可能被浏览器关掉，小窗里的后续代码不会执行，所以由这里完成启用
chrome.permissions.onAdded.addListener(() => enqueue(async () => {
  const { pending } = await chrome.storage.session.get('pending');
  if (!pending) { await syncScripts(); return; } // 用户在浏览器设置里重新授权
  if ((await enable(pending.origin, pending.tabId)).ok) await chrome.storage.session.remove('pending');
}));
chrome.permissions.onRemoved.addListener(() => enqueue(syncScripts));
chrome.runtime.onInstalled.addListener(() => enqueue(syncScripts));
chrome.runtime.onStartup.addListener(() => enqueue(syncScripts));
