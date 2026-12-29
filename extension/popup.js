// 插件小窗：对当前网站启用 / 停用，或手动指定输入框和图片。
const $ = (id) => document.getElementById(id);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const url = tab?.url ? new URL(tab.url) : null;
const origin = url && /^https?:$/.test(url.protocol) ? url.origin : null;
const send = (type) => chrome.runtime.sendMessage({ target: 'background', type, origin, tabId: tab.id });

async function render(note = '') {
  $('site').textContent = origin ?? '';
  if (!origin) { $('note').textContent = '这个页面不能使用，请在网站登录页打开。'; return; }
  // 用户可能在浏览器设置里收回了权限，此时名单里有也不会运行
  const permitted = await chrome.permissions.contains({ origins: [`${url.protocol}//${url.hostname}/*`] });
  const site = permitted && ((await chrome.storage.local.get('sites')).sites ?? {})[origin];
  $('toggle').hidden = false;
  $('toggle').textContent = site ? '在本站停用' : '在本站启用';
  $('toggle').className = site ? 'on' : '';
  $('pick').hidden = !site;
  $('reset').hidden = !site || !site.input;
  $('note').textContent = note || (site ? '已启用：点进验证码框就会自动填写。' : '只在您启用的网站运行，图片不会传到外部。');
}

$('toggle').onclick = async () => {
  if ($('toggle').className === 'on') { await send('disable'); return render(); }
  // 授权必须紧跟点击发起，前面不能有等待；所以先发起授权，同时记下待启用的网站
  const asked = chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] });
  chrome.storage.session.set({ pending: { origin, tabId: tab.id } });
  const granted = await asked;
  const result = granted ? await send('enable') : null;
  await chrome.storage.session.remove('pending');
  render(granted ? (result?.ok ? '' : '启用失败，请刷新页面后重试。') : '没有授权，未启用。');
};

$('pick').onclick = async () => {
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'pick' }, { frameId: 0 });
    window.close();
  } catch { render('请先刷新页面再试。'); }
};

$('reset').onclick = async () => {
  const { sites } = await chrome.storage.local.get('sites');
  sites[origin] = {};
  await chrome.storage.local.set({ sites });
  render('已恢复自动查找。');
};

render();
