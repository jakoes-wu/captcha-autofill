// 本地自动测试，对应方案第 8 节 T1～T7。前置条件见 browser.mjs；samples/real 缺失时跳过 T1 并明确提示。
// 用法：node tests/local.mjs
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const SAMPLES = new URL('../samples/real/', import.meta.url);
const hasSamples = existsSync(new URL('labels.txt', SAMPLES));

// 仿真登录页：bound 记录“网页绑定的变量”，只有收到 input 事件才更新，用来发现“看着有字、提交为空”
const draw = `function draw(c,t){c.width=100;c.height=30;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,100,30);
x.font='22px Verdana';[...t].forEach((ch,i)=>{x.fillStyle=['#7a4fc0','#1a9a4a','#2a2a8a','#40b060'][i%4];x.fillText(ch,8+i*24,23)})}
function url(t){const c=document.createElement('canvas');draw(c,t);return c.toDataURL()}
const bound={};document.addEventListener('input',e=>bound[e.target.id]=e.target.value);`;
const row = (attrs, media) => `<div class=item><span class=wrap><input id=code ${attrs}><span class=suffix>${media}</span></span></div>`;
const img = '<img id=pic style="width:80px;height:30px">';
const page = (codeRow, script, password = '<div class=item><span><input id=pwd type=password></span></div>') =>
  `<!doctype html><meta charset=utf-8><form><div class=item><span><input id=user></span></div>${password}${codeRow}</form><script>${draw}${script}</script>`;
const pages = {
  '/hint': page(row('placeholder=请输入验证码', img), `pic.src=url('7026')`),
  '/nohint': page(row('', img), `pic.src=url('4821')`),
  '/canvas': page(row('name=captcha', '<canvas id=pic style="width:80px;height:30px"></canvas>'), `draw(pic,'3957');pic.onclick=()=>draw(pic,'6184')`),
  '/canvas-late': page(row('name=captcha', '<canvas id=pic style="width:80px;height:30px"></canvas>') + '<a id=again>换一张</a>', `draw(pic,'3957');again.onclick=()=>setTimeout(()=>draw(pic,'6184'),600)`),
  '/late': page(row('placeholder=验证码', '<img id=pic>'), `setTimeout(()=>{pic.src=url('5273')},900)`),
  '/logo': page(row('placeholder=用户名', img), `pic.src=url('7026')`),
  '/sms': page(row('placeholder=请输入短信验证码', img), `pic.src=url('7026')`),
  '/search': page(row('placeholder=搜索', img), `pic.src=url('7026')`, ''),
  '/blank': page(row('placeholder=验证码', img), `const c=document.createElement('canvas');c.width=100;c.height=30;pic.src=c.toDataURL()`),
  '/cross': page(row('placeholder=验证码', img), `pic.src='http://127.0.0.1:'+(+location.port+1)+'/x.svg'`),
  '/manual': `<!doctype html><meta charset=utf-8><input id=code><input id=other><p style="margin-top:80px"><img id=pic style="width:300px;height:90px"></p><script>${draw}pic.src=url('5938')</script>`,
};
const handler = (req, res) => {
  if (req.url === '/x.svg') { res.setHeader('content-type', 'image/svg+xml'); return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="30"><text y="22">1234</text></svg>'); }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(pages[req.url] ?? 'none');
};
// 两个相邻端口：第二个端口不启用，也用来提供跨域图片
async function listen() {
  for (let port = 18730; port < 18790; port += 2) {
    try {
      const servers = [createServer(handler), createServer(handler)];
      await Promise.all(servers.map((s, i) => new Promise((ok, no) => s.once('error', no).listen(port + i, '127.0.0.1', ok))));
      return { port, servers };
    } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
  throw new Error('没有空闲端口');
}

const { port, servers } = await listen();
const t = await launch(['http://127.0.0.1/*']);
let failed = 0;
const report = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? '通过' : '失败'}  ${name}  ${detail}`); };
const errors = [];
const open = async (path, p = port) => {
  const pg = await t.context.newPage();
  pg.on('pageerror', (e) => errors.push(`${path} ${e.message}`));
  await pg.goto(`http://127.0.0.1:${p}${path}`);
  return pg;
};
const value = (pg) => pg.evaluate(() => [code.value, bound.code ?? '']);
const waitValue = (pg, v) => pg.waitForFunction((v) => code.value === v && bound.code === v, v, { timeout: 8000 }).then(() => true, () => false);
const waitTip = (pg) => pg.waitForSelector('[data-captcha-autofill-tip]', { timeout: 8000 }).then((e) => e.textContent(), () => '');
const settle = (pg) => pg.waitForTimeout(700); // “不该发生”的用例：给足远大于一次识别（几十毫秒）的时间

try {
  const first = await open('/hint');
  await first.focus('#code'); await settle(first);
  report('T7 启用前不动作', (await value(first))[0] === '');
  await first.evaluate(() => code.blur());
  const enabled = await t.send('enable', first);
  // 第一次识别时识别页还在加载，此刻立刻换图曾导致报错不填
  await first.focus('#code');
  await first.evaluate(async () => { for (const c of ['1357', '7026']) { await new Promise((r) => setTimeout(r, 25)); pic.src = url(c); } });
  report('T2 有提示文字（启用后不刷新）', enabled.ok && await waitValue(first, '7026'), JSON.stringify(await value(first)));

  await Promise.all([
    (async () => { const p = await open('/nohint'); await p.focus('#code'); report('T2 无提示文字', await waitValue(p, '4821'), JSON.stringify(await value(p))); })(),
    (async () => {
      const p = await open('/canvas'); await p.focus('#code'); report('T2 canvas', await waitValue(p, '3957'), JSON.stringify(await value(p)));
      await p.click('#pic'); report('T4 canvas 点击换图', await waitValue(p, '6184'), JSON.stringify(await value(p)));
    })(),
    (async () => {
      const p = await open('/canvas-late'); await p.focus('#code'); await waitValue(p, '3957'); await p.click('#again');
      report('T4 canvas 延迟重画', await waitValue(p, '6184'), JSON.stringify(await value(p)));
    })(),
    (async () => { const p = await open('/late'); await p.focus('#code'); report('T2 图片晚于点击出现', await waitValue(p, '5273'), JSON.stringify(await value(p))); })(),
    (async () => {
      const p = await open('/nohint'); await p.focus('#user'); await settle(p); await p.focus('#pwd'); await settle(p);
      report('T3 用户名和密码框不填', await p.evaluate(() => user.value === '' && pwd.value === '' && code.value === ''));
    })(),
    ...['/sms', '/search', '/logo'].map(async (path) => { const p = await open(path); await p.focus('#code'); await settle(p); report(`T3 ${path} 不填`, (await value(p))[0] === ''); }),
    (async () => {
      const p = await open('/hint'); await p.focus('#code'); await waitValue(p, '7026');
      await p.evaluate(async () => { for (const c of ['1357', '2468', '8024', '9315', '6240']) { pic.src = url(c); await new Promise((r) => setTimeout(r, 15)); } });
      await settle(p); report('T4 连续换图填最后一张', (await value(p)).every((v) => v === '6240'), JSON.stringify(await value(p)));
      await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 100; c.height = 30; pic.src = c.toDataURL(); });
      await waitTip(p); report('T4 换成认不出的图时清掉旧结果', (await value(p)).every((v) => v === ''), JSON.stringify(await value(p)));
    })(),
    (async () => {
      const p = await open('/hint'); await p.evaluate(() => { code.value = '99'; }); await p.focus('#code'); await settle(p);
      await p.evaluate(() => { pic.src = url('1357'); }); await settle(p); report('T5 不覆盖手输内容', (await value(p))[0] === '99');
    })(),
    ...[['/cross', '不允许读取'], ['/blank', '认不准']].map(async ([path, text]) => {
      const p = await open(path); await p.waitForFunction(() => pic.complete); await p.focus('#code'); const tip = await waitTip(p);
      report(`T6 ${path} 只提示不填`, tip.includes(text) && (await value(p))[0] === '', tip);
    }),
    (async () => { const p = await open('/hint', port + 1); await p.focus('#code'); await settle(p); report('T7 同主机未启用端口不动作', (await value(p))[0] === ''); })(),
    (async () => {
      const p = await open('/manual');
      await t.admin.evaluate(async (u) => { const tab = (await chrome.tabs.query({})).find((x) => x.url === u); await chrome.tabs.sendMessage(tab.id, { type: 'pick' }, { frameId: 0 }); }, p.url());
      await p.click('#code'); await p.click('#pic'); report('手动指定位置', await waitValue(p, '5938'), JSON.stringify(await value(p)));
    })(),
  ]);

  if (hasSamples) {
    const labels = readFileSync(new URL('labels.txt', SAMPLES), 'utf8').trim().split(/\s+/);
    const files = labels.map((_, i) => readFileSync(new URL(`${String(i).padStart(3, '0')}.png`, SAMPLES)).toString('base64'));
    const out = await t.admin.evaluate(async (files) => {
      const { recognizeImage } = await import('./engine.js');
      const list = []; const start = performance.now(); let first = 0;
      for (const f of files) {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${f}`)).blob());
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d'); ctx.drawImage(bitmap, 0, 0);
        const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        list.push(await recognizeImage({ rgba: data, width: bitmap.width, height: bitmap.height }));
        first ||= performance.now() - start;
      }
      return { list, first, each: (performance.now() - start - first) / (files.length - 1) };
    }, files);
    const bad = labels.flatMap((l, i) => (out.list[i].text === l ? [] : [[i, l, out.list[i]]]));
    report('T1 真实样本', !bad.length, `${labels.length - bad.length}/${labels.length}，首张含加载 ${out.first.toFixed(0)}ms，之后 ${out.each.toFixed(0)}ms/张 ${JSON.stringify(bad.slice(0, 5))}`);
  } else console.log('跳过  T1：没有 samples/real（真实样本不入库）');

  // 放最后：停用会影响同一网站的其它用例
  await t.send('disable', first);
  const p = await open('/hint'); await p.focus('#code'); await settle(p); report('T7 停用后不动作', (await value(p))[0] === '');
  report('页面无未捕获报错', !errors.length, errors.join('; '));
} finally {
  await t.close(); servers.forEach((s) => { s.closeAllConnections(); s.close(); });
}
console.log(failed ? `有 ${failed} 项失败` : '全部通过');
process.exit(failed ? 1 : 0);
