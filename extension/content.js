// 在已启用的网站里运行：找验证码输入框和图片、取像素、填写。只处理验证码框，不读取密码框内容。
(() => {
  // 启用时会补注入一次，刷新后又会自动注入；重复运行会导致重复填写
  if (window.__captchaAutofill) return;
  window.__captchaAutofill = true;

  const TAG = '[captcha-autofill]';
  const TIMEOUT_MS = 5000;
  const TEXT_INPUTS = 'input:not([type]), input[type=text], input[type=tel], input[type=number]';
  const MESSAGES = {
    low_confidence: '验证码认不准，请手动输入',
    unreadable: '这个网站的验证码图片不允许读取，请手动输入',
    timeout: '识别超时，请手动输入',
    default: '识别失败，请手动输入',
  };

  let site = null;       // 本网站的设置；null 表示没启用（权限不分端口，同主机其它端口也会跑到这里）
  let target = null;     // 当前处理的输入框
  let waiting = null;    // 已获得焦点、但图片还没出现的输入框；图片加载后再判断
  let sequence = 0;      // 识别序号；返回时不是最新的就丢弃，防止旧图结果填给新图
  const lastPixels = new WeakMap(); // 输入框 → 上次识别的画面，用来发现 canvas 重画
  const autoValues = new WeakMap(); // 输入框 → 上次自动填的值，用来区分用户手输

  const isVisible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const isTextInput = (el) => el instanceof HTMLInputElement && el.matches(TEXT_INPUTS) && !el.readOnly && !el.disabled;

  function looksLikeCaptchaImage(el) {
    const { width, height } = el.getBoundingClientRect();
    if (/logo/i.test(`${el.id} ${el.className} ${el.alt ?? ''}`)) return false;
    return width >= 50 && width <= 220 && height >= 18 && height <= 80 && width / height >= 1.8 && width / height <= 6 && isVisible(el);
  }

  // 返回输入框对应的验证码图片；找不到或不唯一返回 null（宁可不动作，也不往别的框里填字）
  function findImage(input) {
    if (site.input) return input === document.querySelector(site.input) ? document.querySelector(site.image) : null;
    const hint = [input.placeholder, input.name, input.id, input.getAttribute('aria-label')].join(' ');
    if (/短信|手机|邮箱|邮件|sms|phone|mobile|e-?mail/i.test(hint)) return null;
    // 有的登录框没有任何提示文字，此时要求页面上有密码框；否则登录后的搜索框旁有小图也会误填
    // 不能把单独的 code 当提示：业务页面里“编码”类输入框也常叫 code
    const hasHint = /验证码|驗證碼|校验码|captcha|verif|vcode/i.test(hint);
    // 用户名框旁常有公司标志，尺寸和验证码图差不多
    if (!hasHint && /用户|账号|帐号|账户|工号|user|account|\blogin\b/i.test(hint)) return null;
    if (!hasHint && ![...document.querySelectorAll('input[type=password]')].some(isVisible)) return null;
    let box = input.parentElement;
    for (let level = 0; box && level < 5; level++, box = box.parentElement) {
      // 范围里出现别的输入框，说明已越出验证码这一行，再往上会让用户名框也“找到”图片
      if ([...box.querySelectorAll('input')].some((el) => el !== input && (isTextInput(el) || el.type === 'password') && isVisible(el))) return null;
      const images = [...box.querySelectorAll('img, canvas')].filter(looksLikeCaptchaImage);
      if (images.length) return images.length === 1 ? images[0] : null;
    }
    return null;
  }

  // 读取像素。跨域图片会抛错；不能改为重新请求图片地址，那样通常会换一张新码，填了必错。
  function readPixels(image) {
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    const scale = Math.min(1, 400 / w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; // 透明底的图按白底处理，否则会变成黑底黑字
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let binary = '';
    for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
    return { width: canvas.width, height: canvas.height, rgba: btoa(binary) };
  }

  function write(input, value) {
    // 用浏览器原生方法赋值再发事件：React 会拦截直接赋值，Vue 靠 input 事件更新，缺一就会“看着有字、提交为空”
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    autoValues.set(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  let tip = null;
  function showTip(input, text) {
    tip?.remove();
    const r = input.getBoundingClientRect();
    tip = document.createElement('div');
    tip.dataset.captchaAutofillTip = '';
    tip.textContent = text;
    Object.assign(tip.style, {
      position: 'fixed', left: `${r.left}px`, top: `${r.bottom + 6}px`, zIndex: 2147483647, padding: '6px 10px',
      background: '#1f2329', color: '#fff', font: '13px/1.4 system-ui, sans-serif', borderRadius: '6px', pointerEvents: 'none',
    });
    document.documentElement.append(tip);
    const own = tip;
    setTimeout(() => own.remove(), 3500);
  }

  const canWrite = (input) => input.value === '' || input.value === autoValues.get(input);

  function fail(input, reason) {
    console.info(TAG, '未填写', `reason=${reason}`);
    // 换图后认不准时，框里若还留着上一张的结果，用户会误以为已填好
    if (input.value && canWrite(input)) write(input, '');
    showTip(input, MESSAGES[reason] ?? MESSAGES.default);
  }

  async function run(input) {
    const image = findImage(input);
    if (!image) return;
    if (!canWrite(input)) { console.debug(TAG, '未处理 reason=user_input'); return; }
    if (image instanceof HTMLImageElement && !(image.complete && image.naturalWidth)) return; // 还没加载好，等 load 事件再来
    const mine = ++sequence;
    let pixels;
    try { pixels = readPixels(image); } catch { return fail(input, 'unreadable'); }
    lastPixels.set(input, pixels.rgba);
    let timer;
    const result = await Promise.race([
      chrome.runtime.sendMessage({ target: 'background', type: 'recognize', ...pixels }).catch(() => null),
      new Promise((resolve) => { timer = setTimeout(resolve, TIMEOUT_MS, { ok: false, reason: 'timeout' }); }),
    ]);
    clearTimeout(timer);
    if (mine !== sequence || !site) { console.debug(TAG, '丢弃过期结果'); return; }
    if (!canWrite(input)) return; // 识别期间用户已自己输入
    if (!result?.ok) return fail(input, result?.reason ?? 'no_response');
    console.info(TAG, '已填写', `confidence=${result.confidence.toFixed(2)}`, `elapsed_ms=${result.elapsedMs}`);
    tip?.remove();
    if (input.value !== result.text) write(input, result.text);
  }

  function onFocus(input) {
    if (!site || picking || !isTextInput(input)) return;
    if (!findImage(input)) {
      waiting = input;
      console.debug(TAG, '未处理 reason=no_image');
      return;
    }
    waiting = null;
    target = input;
    run(input);
  }

  document.addEventListener('focusin', (e) => onFocus(e.target), true);
  // 图片的 load 事件不冒泡，但捕获阶段能收到；这样即使网页换图时重建了图片元素也不会漏
  document.addEventListener('load', (e) => {
    if (!site || !(e.target instanceof HTMLImageElement)) return;
    if (waiting && waiting === document.activeElement && findImage(waiting) === e.target) { target = waiting; waiting = null; }
    if (target?.isConnected && findImage(target) === e.target) run(target);
  }, true);
  // canvas 重画没有事件，何时画完也不确定，只能定时比对画面；仅在当前验证码是 canvas 时才读像素
  setInterval(() => {
    if (!site || document.hidden || !target?.isConnected) return;
    const image = findImage(target);
    if (!(image instanceof HTMLCanvasElement) || !canWrite(target)) return;
    try { if (readPixels(image).rgba === lastPixels.get(target)) return; } catch { return; } // 读不出时 run 已提示过
    run(target);
  }, 400);

  // ---- 手动指定位置 ----
  let picking = false;

  function selectorOf(el) {
    const parts = [];
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      // 带数字的 id 多为框架自动生成，刷新就变，不能用来记位置
      if (node.id && !/\d/.test(node.id) && document.querySelectorAll(`#${CSS.escape(node.id)}`).length === 1) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const index = [...node.parentElement.children].filter((c) => c.localName === node.localName).indexOf(node) + 1;
      parts.unshift(`${node.localName}:nth-of-type(${index})`);
    }
    return parts.join(' > ');
  }

  function pickOne(text, isWanted) {
    return new Promise((resolve) => {
      const bar = document.createElement('div');
      bar.textContent = `${text}（按 Esc 取消）`;
      Object.assign(bar.style, {
        position: 'fixed', left: '50%', top: '16px', transform: 'translateX(-50%)', zIndex: 2147483647, padding: '10px 18px',
        background: '#1664ff', color: '#fff', font: '15px/1.4 system-ui, sans-serif', borderRadius: '8px', pointerEvents: 'none',
      });
      document.documentElement.append(bar);
      const finish = (value) => {
        bar.remove();
        removeEventListener('click', onClick, true);
        removeEventListener('keydown', onKey, true);
        resolve(value);
      };
      const onClick = (e) => {
        // 拦住点击，避免选图片时触发网页的“换一张”
        e.preventDefault();
        e.stopImmediatePropagation();
        const hit = document.elementsFromPoint(e.clientX, e.clientY).find(isWanted);
        if (hit) finish(hit);
      };
      const onKey = (e) => { if (e.key === 'Escape') finish(null); };
      addEventListener('click', onClick, true);
      addEventListener('keydown', onKey, true);
    });
  }

  async function pick() {
    if (picking) return;
    picking = true;
    try {
      const input = await pickOne('第 1 步：点一下验证码输入框', isTextInput);
      const image = input && await pickOne('第 2 步：点一下验证码图片', (el) => el.matches('img, canvas'));
      if (!image) return;
      const { sites } = await chrome.storage.local.get('sites');
      if (!sites?.[location.origin]) return;
      sites[location.origin] = { input: selectorOf(input), image: selectorOf(image) };
      await chrome.storage.local.set({ sites });
      site = sites[location.origin];
      target = input;
      run(input);
    } finally { picking = false; }
  }

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.type !== 'pick' || !site) return;
    reply({ ok: true });
    pick();
  });

  // ---- 启用状态 ----
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.sites) site = changes.sites.newValue?.[location.origin] ?? null;
  });
  chrome.storage.local.get('sites').then(({ sites }) => {
    site = sites?.[location.origin] ?? null;
    if (site && document.activeElement) onFocus(document.activeElement); // 有的网页一打开光标就在框里
  });
})();
