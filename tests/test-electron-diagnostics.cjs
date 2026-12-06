'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createRun} = require('../scripts/lib/test-artifacts.cjs');
const {runtimeFiles} = require('../scripts/package-desktop.cjs');
const {hashFile, prepareWorkspace, parsePs, tree} = require('../scripts/lib/electron-diagnostics.cjs');

function write(directory, name, value = '') {
  const file = path.join(directory, name);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, value);
  return file;
}

const rows = parsePs('4 3 4096 /grandchild\n1 0 1024 /init\n2 1 2048 /app with space\n3 2 1024 /child\n5 1 8192 /other\n');
assert.deepEqual(tree(rows, 2).map(row => row.pid), [4, 2, 3]);
assert.equal(rows[2].command, '/app with space');
assert.deepEqual(tree(rows, 99), []);

const fixture = createRun({prefix:'electron-diagnostics-fixture-', removeEntire:true});
let passed = false;
try {
  const sourceRoot = path.join(fixture.dir, 'checkout');
  const external = write(fixture.dir, 'external/workspace.furnish.json', '{"external":true}');
  const explicit = write(sourceRoot, 'projects/workspace.furnish.json', '{"explicit":true}');
  write(sourceRoot, '.local/storage.json', JSON.stringify({version:1, directory:path.dirname(external)}));
  write(sourceRoot, 'projects/1601/cases/private/case.furnish.json');
  write(sourceRoot, 'projects/1601/project.json',JSON.stringify({format:1,planId:'fixture',modelManifest:'assets/runtime/manifest.json'}));
  write(sourceRoot, 'projects/1601/assets/runtime/manifest.json',JSON.stringify({format:1,assets:{FurnishFixtureAsset:'fixture-blender-asset.js'}}));
  write(sourceRoot, 'projects/1601/assets/runtime/fixture-blender-asset.js');
  write(sourceRoot, 'index.html');
  for (const name of runtimeFiles) write(sourceRoot, path.join('scripts', name));

  for (const source of [explicit, undefined]) {
    const job = createRun({parent:fixture.dir, prefix:'profile-', env:{}});
    const previousOverride = process.env.FURNISH_TEST_PROJECT;
    delete process.env.FURNISH_TEST_PROJECT;
    let input;
    try {
      input = prepareWorkspace(job, {sourceRoot, source});
      const expected = source || external;
      assert.equal(input.source, expected);
      assert.equal(input.sourceHash, hashFile(expected));
      const copy = path.join(input.workspace, 'projects/workspace.furnish.json');
      assert.equal(hashFile(copy), input.sourceHash);
      assert.ok(fs.existsSync(path.join(input.workspace, 'scripts/serve.cjs')));
      assert.ok(fs.existsSync(path.join(input.workspace, 'projects/1601/assets/runtime/fixture-blender-asset.js')));
      assert.ok(!fs.existsSync(path.join(input.workspace, '.local/storage.json')));
      assert.ok(!fs.existsSync(path.join(input.workspace, 'projects/1601/cases')));
      write(job.dir, 'memory.json', 'evidence');
      const profile = job.discard('profile');
      write(profile, 'GPUCache/generated');
      write(profile, 'Local Storage/user-edit');
    } finally {
      if (previousOverride !== undefined) process.env.FURNISH_TEST_PROJECT = previousOverride;
      job.finish(source === explicit);
    }
    assert.ok(!fs.existsSync(path.join(input.workspace, 'scripts/serve.cjs')));
    assert.equal(hashFile(path.join(input.workspace, 'projects/workspace.furnish.json')), input.sourceHash);
    assert.equal(fs.readFileSync(path.join(job.dir, 'memory.json'), 'utf8'), 'evidence');
    assert.ok(!fs.existsSync(path.join(job.dir, 'profile/GPUCache')));
    assert.ok(fs.existsSync(path.join(job.dir, 'profile/Local Storage/user-edit')));
  }
  passed = true;
  console.log('Electron diagnostics: workspace isolation, evidence retention, cache cleanup and RSS process tree passed.');
} finally {
  fixture.finish(passed);
}
