'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { _electron } = require('playwright');
const { createRun } = require('../scripts/lib/test-artifacts.cjs');
const { version } = require('../package.json');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function main() {
  const [archive] = process.argv.slice(2);
  assert(archive, 'Pass a Furnish release ZIP or macOS DMG');
  const mac = process.platform === 'darwin';
  assert(mac || process.platform === 'win32', 'Run on the release target platform');
  const dmg = path.extname(archive) === '.dmg';
  assert(!dmg || mac, 'Mount the DMG on macOS');
  const name = mac ? 'Furnish-macos-arm64' : 'Furnish-windows-x64';
  const job = createRun({
    parent: path.resolve(__dirname, '../verification.noindex/desktop-verification'),
    prefix: 'portable-release-',
  });
  const extracted = job.discard('extracted');
  const profile = job.discard('profile');
  let desktop;
  let passed = false;
  try {
    fs.mkdirSync(extracted);
    if (dmg) {
      // Launch a writable copy, as users do after mounting the read-only image.
      const mount = path.join(job.dir, 'mount');
      fs.mkdirSync(mount);
      execFileSync('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, path.resolve(archive)]);
      try {
        execFileSync('/usr/bin/ditto', [path.join(mount, name), path.join(extracted, name)]);
      } finally {
        execFileSync('hdiutil', ['detach', mount]);
        fs.rmdirSync(mount);
      }
    } else if (mac) {
      execFileSync('/usr/bin/ditto', ['-x', '-k', path.resolve(archive), extracted]);
    } else {
      execFileSync('pwsh.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        '$ErrorActionPreference = "Stop"; Expand-Archive -LiteralPath $env:FURNISH_RELEASE_ZIP -DestinationPath $env:FURNISH_RELEASE_EXTRACTED',
      ], {
        env: { ...process.env, FURNISH_RELEASE_ZIP: path.resolve(archive), FURNISH_RELEASE_EXTRACTED: extracted },
      });
    }
    const root = path.join(extracted, name);
    for (const entry of ['projects', '.local', 'furnish-desktop.json', 'node_modules']) {
      assert(!fs.existsSync(path.join(root, entry)), `Unexpected release entry: ${entry}`);
    }
    const bundle = path.join(root, 'Furnish.app');
    const executablePath = mac ? path.join(bundle, 'Contents/MacOS/Electron') : path.join(root, 'Furnish.exe');
    assert(fs.statSync(executablePath).isFile());
    if (mac) {
      execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
      const plist = path.join(bundle, 'Contents/Info.plist');
      for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) {
        const value = execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], { encoding: 'utf8' });
        assert.equal(value.trim(), version);
      }
    } else {
      require('../scripts/windows-integrity.cjs').assertDesktopIntegrity(executablePath);
    }
    const port = await freePort();
    const env = { ...process.env, FURNISH_PORT: String(port), FURNISH_DESKTOP_PROFILE: profile };
    delete env.FURNISH_DESKTOP_ROOT;
    delete env.ELECTRON_RUN_AS_NODE;
    desktop = await _electron.launch({ executablePath, env, timeout: 60000 });
    const window = await desktop.firstWindow();
    const errors = [];
    window.on('pageerror', error => errors.push(error.message));
    await window.waitForURL(`http://127.0.0.1:${port}/`);
    await window.waitForFunction(() => typeof repositoryBooting !== 'undefined' && !repositoryBooting && !!window.FurnishRepository);
    await window.locator('#repository-loading').waitFor({ state: 'hidden' });
    assert.equal(await desktop.evaluate(({ app }) => app.getVersion()), version);
    assert.deepEqual(errors, []);
    await window.screenshot({ path: path.join(job.dir, 'portable-2d.png') });
    passed = true;
    console.log(`PASS ${name} ${version}: ${dmg ? 'mounted DMG and copied folder' : 'extracted ZIP'}, native launch and 2D workspace.`);
  } finally {
    try {
      if (desktop) await desktop.close();
      // Electron's signed framework contains symlinks. Remove only this test's
      // program copy so the artifact manager can still clean the profile caches.
      fs.rmSync(extracted, { recursive: true, force: true });
    } finally {
      job.finish(passed);
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
