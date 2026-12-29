// 真实网站实测（方案 T8）：打开登录页，点进验证码框，换图多次，把“图片 + 填入值”拼成对照图供人工核对。
// 只识别填写，不输入账号、不提交登录。前置条件见 browser.mjs，另需能访问目标网站（内网先连 VPN）。
// 用法：node tests/site.mjs <登录页网址> <输出图片.png> <验证码图片的 CSS 选择器> [次数，默认 10]
import { launch } from './browser.mjs';

const [url, out, selector, count = '10'] = process.argv.slice(2);
if (!selector) { console.log('用法：node tests/site.mjs <登录页网址> <输出图片.png> <验证码图片的 CSS 选择器> [次数，默认 10]'); process.exit(/^(-h|--help)$/.test(url) ? 0 : 2); }
const t = await launch([`${new URL(url).protocol}//${new URL(url).hostname}/*`]);
try {
  const p = await t.context.newPage();
  await p.goto(url, { waitUntil: 'commit', timeout: 30000 });
  const pic = p.locator(selector).first();
  await pic.waitFor({ timeout: 60000 });
  await p.waitForFunction((s) => document.querySelector(s)?.naturalWidth > 0, selector, { timeout: 20000 });
  console.log('启用', JSON.stringify(await t.send('enable', p)));
  // 离图片最近的那一层里的输入框就是验证码框
  await pic.evaluate((el) => { let box = el; while (!box.querySelector('input')) box = box.parentElement; box.querySelector('input').dataset.captchaTest = ''; });
  const rows = [];
  let last = { src: '', value: '' };
  for (let i = 0; i < Number(count); i++) {
    if (i) await pic.click(); else await p.focus('[data-captcha-test]');
    const ok = await p.waitForFunction(({ selector, last }) => {
      const src = document.querySelector(selector)?.src;
      const { value } = document.querySelector('[data-captcha-test]');
      return src && src !== last.src && value && value !== last.value && { src, value };
    }, { selector, last }, { timeout: 10000 }).then((h) => h.jsonValue(), () => null);
    rows.push(ok ?? { src: '', value: '未填' });
    if (ok) last = ok;
  }
  const others = await p.evaluate(() => [...document.querySelectorAll('input')].filter((e) => !('captchaTest' in e.dataset) && /^(text|password)$/.test(e.type) && e.value).length);
  await p.screenshot({ path: out.replace(/\.png$/, '-page.png') });
  const sheet = await t.context.newPage();
  await sheet.setContent(rows.map((r) => `<div style="display:inline-block;margin:8px;font:28px monospace"><img src="${r.src}" style="width:150px;vertical-align:middle"> → ${r.value}</div>`).join(''));
  await sheet.screenshot({ path: out });
  console.log('填入', rows.map((r) => r.value).join(' '), '| 其它输入框被填个数', others);
} finally { await t.close(); }
process.exit(0);
