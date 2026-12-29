// 隐藏的识别页：收图片、回文字。模型常驻约几十 MB 内存，闲置后自行关闭，下次由后台重建。
import { recognizeImage } from './engine.js';

const IDLE_CLOSE_MS = 5 * 60 * 1000;
let idleTimer = setTimeout(() => window.close(), IDLE_CLOSE_MS);

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.target !== 'offscreen') return false;
  clearTimeout(idleTimer);
  const started = performance.now();
  const rgba = Uint8Array.from(atob(message.rgba), (c) => c.charCodeAt(0));
  recognizeImage({ rgba, width: message.width, height: message.height })
    .catch((e) => { console.error('[captcha-autofill] 识别出错', e); return { ok: false, reason: 'recognize_failed' }; })
    .then((result) => {
      idleTimer = setTimeout(() => window.close(), IDLE_CLOSE_MS);
      reply({ ...result, elapsedMs: Math.round(performance.now() - started) });
    });
  return true; // 告诉浏览器稍后才回复
});
