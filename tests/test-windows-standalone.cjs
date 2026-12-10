'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');
const { createRun } = require('../scripts/lib/test-artifacts.cjs');
const { configuration } = require('../scripts/lib/browser-verification.cjs');
const { version } = require('../package.json');

async function waitFor(check, label) {
  const deadline = Date.now() + 60000;
  do {
    if (await check()) return;
    await delay(300);
  } while (Date.now() < deadline);
  throw Error('Timed out: ' + label);
}

async function main() {
  const [input] = process.argv.slice(2);
  assert(process.platform === 'win32' && input, 'Run on Windows with a standalone EXE');
  const job = createRun({
    parent: path.resolve(__dirname, '../verification.noindex/desktop-verification'),
    prefix: 'standalone-exe-',
  });
  const server = net.createServer();
  const port = await new Promise((resolve, reject) => {
    server.once('error', reject).listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
  await new Promise(resolve => server.close(resolve));
  const local = path.join(job.dir, 'local');
  const root = path.join(local, 'Furnish', 'Standalone', version, 'Furnish-windows-x64');
  const exe = path.join(root, 'Furnish.exe');
  const env = { ...process.env, LOCALAPPDATA: local, FURNISH_DESKTOP_PROFILE: job.discard('profile'), FURNISH_PORT: String(port) };
  delete env.FURNISH_DESKTOP_ROOT;
  delete env.ELECTRON_RUN_AS_NODE;
  const url = `http://127.0.0.1:${port}/`;
  const ready = async () => (await fetch(url).catch(() => null))?.ok;
  const windows = command => execFileSync('pwsh.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    '$furnishApp = Get-Process -Name Furnish -ErrorAction SilentlyContinue | ' +
    'Where-Object { $_.Path -eq $env:FURNISH_TEST_APP }; ' + command,
  ], { encoding: 'utf8', env: { ...process.env, FURNISH_TEST_APP: exe }, windowsHide: true }).trim();
  const close = async () => {
    windows('$furnishApp | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [void] $_.CloseMainWindow() }');
    await waitFor(async () => !await ready(), 'owned server exits');
    await waitFor(() => !windows('$furnishApp.Id'), 'desktop releases its profile');
  };
  const launch = async () => {
    const child = spawn(path.resolve(input), [], {
      env, stdio: ['ignore', 'ignore', 'inherit'], signal: AbortSignal.timeout(60000),
    });
    await new Promise((resolve, reject) => {
      child.once('error', reject).once('exit', code => code === 0 ? resolve() : reject(Error('Launcher exited ' + code)));
    });
    await waitFor(ready, 'Furnish server starts');
    await waitFor(() => windows('($furnishApp | Where-Object MainWindowHandle -ne 0).Id'), 'native Furnish window opens');
  };

  let browser, passed = false;
  try {
    assert(!fs.existsSync(root));
    await launch();
    assert.equal(require(path.join(root, 'resources/app/package.json')).version, version);
    const installed = fs.statSync(exe).mtimeMs;
    browser = await chromium.launch(configuration().launchOptions);
    const page = await browser.newPage();
    await page.goto(url);
    await page.locator('#repository-loading').waitFor({ state: 'hidden' });
    await close();

    const fixture = path.join(__dirname, 'fixtures/fictional-workspace.furnish.json');
    const saved = path.join(root, 'projects/workspace.furnish.json');
    const expected = require('../src/core/repository-core.js').parse(JSON.parse(fs.readFileSync(fixture, 'utf8')));
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    fs.copyFileSync(fixture, saved);
    await launch();
    assert.equal(fs.statSync(exe).mtimeMs, installed);
    const reopened = await browser.newPage();
    await reopened.goto(url);
    await reopened.locator('#repository-loading').waitFor({ state: 'hidden' });
    const restored = await reopened.evaluate(() => ({ plan: PLAN.id, furniture: state.furniture.map(item => item.id) }));
    assert.equal(restored.plan, expected.planId);
    assert.deepEqual(restored.furniture, expected.work[expected.planId].furniture.map(item => item.id));
    await reopened.screenshot({ path: path.join(job.dir, '2d.png') });
    passed = true;
    console.log('PASS standalone EXE: first launch, native window, reuse of the extracted runtime and saved workspace recovery.');
  } finally {
    try {
      if (browser) await browser.close();
      await close();
      for (const entry of ['projects', '.local']) {
        const source = path.join(root, entry);
        if (fs.existsSync(source)) fs.renameSync(source, path.join(job.dir, entry));
      }
      job.discard('local');
    } finally {
      job.finish(passed);
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
