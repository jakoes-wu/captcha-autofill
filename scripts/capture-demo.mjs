// 用真实插件在虚构网站上录演示画面，由 make-assets.py 调用。前置条件同 tests/browser.mjs。
// 用法：node scripts/capture-demo.mjs <输出目录>
import { createServer } from 'node:http';
import { launch } from '../tests/browser.mjs';

const out = process.argv[2];
if (!out || out === '-h' || out === '--help') { console.log('用法：node scripts/capture-demo.mjs <输出目录>'); process.exit(out ? 0 : 2); }
const html = `<!doctype html><meta charset=utf-8><title>Example login</title><style>
body{margin:0;height:100vh;display:grid;place-items:center;background:#eef3fb;font:16px system-ui;color:#1f2329}
form{width:340px;padding:28px 34px;background:#fff;border-radius:12px;box-shadow:0 8px 30px #1a3a7a1f}h1{font-size:21px;text-align:center;margin:0 0 18px}
.r{display:flex;align-items:center;border:1px solid #d0d3d6;border-radius:7px;margin:12px 0;padding:0 10px;height:42px}.r:focus-within{border-color:#1664ff;box-shadow:0 0 0 3px #1664ff26}
input{flex:1;min-width:0;border:0;outline:0;font:inherit;background:none}img{width:90px;height:30px;cursor:pointer}button{width:100%;height:42px;border:0;border-radius:7px;background:#1664ff;color:#fff;font:inherit}
</style><form onsubmit="return false"><h1>Example System</h1><div class=r><input id=user value=demo></div><div class=r><input id=pwd type=password value=example-pass></div>
<div class=r><input id=code placeholder="Captcha"><img id=pic></div><button>Log in</button></form><script>
function show(t){const c=document.createElement('canvas');c.width=180;c.height=60;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,180,60);x.font='42px Verdana';
[...t].forEach((ch,i)=>{x.fillStyle=['#7a4fc0','#1a9a4a','#2a2a8a','#e07a20'][i%4];x.fillText(ch,14+i*42,45)});pic.src=c.toDataURL()}
show('7026');pic.onclick=()=>show('4839')</script>`;
const server = createServer((_, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const view = { viewport: { width: 760, height: 400 }, deviceScaleFactor: 1 };
// 虚构网站只有 http；不关掉自动升级 https，浏览器会拦下它
const t = await launch(['http://login.example.com/*'], ['--disable-features=HttpsUpgrades,HttpsFirstBalancedMode,HttpsFirstBalancedModeAutoEnable', `--host-resolver-rules=MAP login.example.com 127.0.0.1:${server.address().port}`], view);
try {
  const p = await t.context.newPage();
  await p.goto('http://login.example.com/'); await p.waitForFunction(() => pic.complete);
  const shot = (name) => p.screenshot({ path: `${out}/${name}.png` });
  await shot('1-page');
  // 小窗在测试里以普通页面打开，“当前标签页”是它自己，所以替换成演示网站的标签页
  const popup = async (name) => {
    const w = await t.context.newPage(); await w.setViewportSize({ width: 278, height: 10 });
    await w.addInitScript(() => { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = async () => (await q({})).filter((x) => x.url?.startsWith('http://login')); });
    await w.goto(`${t.base}/popup.html`); await w.waitForSelector('#toggle:not([hidden])');
    await w.screenshot({ path: `${out}/${name}.png`, fullPage: true }); await w.close();
  };
  await popup('2-popup');
  await t.send('enable', p); await popup('3-enabled'); await p.bringToFront();
  await p.click('#code'); await p.waitForFunction(() => code.value === '7026'); await shot('4-filled');
  await p.click('#pic'); await p.waitForFunction(() => code.value === '4839'); await shot('5-refilled');
} finally { await t.close(); server.closeAllConnections(); server.close(); }
