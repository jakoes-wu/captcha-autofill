// 测试公用：带着插件启动测试版 Chrome。
// 前置条件：已运行 tools/build.sh；CHROME 环境变量或 ~/.agent-browser 下有 Chrome for Testing
// （正式版 Chrome 不允许用命令行加载插件）。
import { chromium } from 'playwright-core';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = join(homedir(), '.agent-browser/browsers');
  const dir = existsSync(base) && readdirSync(base).filter((d) => d.startsWith('chrome-')).sort().at(-1);
  if (!dir) throw new Error('找不到测试版 Chrome，请设置 CHROME 环境变量');
  return join(base, dir, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
}

// hosts：测试副本预先授予权限的地址。真实的授权弹框无法自动点击，只在测试副本里绕过。
export async function launch(hosts, extraArgs = [], options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'captcha-autofill-'));
  const ext = join(dir, 'ext');
  cpSync(join(ROOT, 'dist'), ext, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify({ ...manifest, host_permissions: hosts }));
  const context = await chromium.launchPersistentContext(join(dir, 'profile'), {
    executablePath: chromePath(), headless: false,
    args: ['--headless=new', '--no-proxy-server', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...extraArgs],
    ...options,
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 });
  const base = `chrome-extension://${worker.url().split('/')[2]}`;
  const admin = await context.newPage();
  await admin.goto(`${base}/popup.html`);
  // 走与插件小窗相同的消息通道启用 / 停用
  const send = (type, page) => (async () => {
    const origin = new URL(page.url()).origin;
    return admin.evaluate(async ([type, origin]) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(origin));
      return chrome.runtime.sendMessage({ target: 'background', type, origin, tabId: tab.id });
    }, [type, origin]);
  })();
  return { context, admin, base, send, close: async () => { await context.close(); rmSync(dir, { recursive: true, force: true }); } };
}
