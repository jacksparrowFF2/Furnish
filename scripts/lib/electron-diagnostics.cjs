'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const workspaceFile = 'workspace/projects/workspace.furnish.json';
const sourceEntries = ['src', 'styles', 'vendor', 'assets', 'templates', 'index.html', 'manifest.webmanifest', 'LICENSE', 'projects/1601/assets'];

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function prepareWorkspace(job, {sourceRoot = root, source = process.env.FURNISH_TEST_PROJECT || require('../workspace-files.cjs').create(sourceRoot).info({inspect:false}).file} = {}) {
  source = path.resolve(source);
  const sourceHash = hashFile(source);
  for (const entry of sourceEntries) {
    const original = path.join(sourceRoot, entry);
    if (fs.existsSync(original)) job.copy(original, path.join('workspace', entry));
  }
  for (const script of require('../package-desktop.cjs').runtimeFiles) {
    job.copy(path.join(sourceRoot, 'scripts', script), path.join('workspace/scripts', script));
  }
  const copy = job.copy(source, workspaceFile, {disposable:false});
  if (hashFile(copy) !== sourceHash || hashFile(source) !== sourceHash) {
    throw Error('源工作区在复制期间发生变化，请重新建立诊断副本');
  }
  return {workspace:path.join(job.dir, 'workspace'), source, sourceHash};
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

function parsePs(output) {
  const rows = [];
  for (const line of output.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/);
    if (match) rows.push({pid:Number(match[1]), ppid:Number(match[2]), rssKiB:Number(match[3]), command:match[4]});
  }
  return rows;
}

function tree(rows, pid) {
  const descendants = new Set([pid]);
  let previousSize;
  do {
    previousSize = descendants.size;
    for (const row of rows) {
      if (descendants.has(row.ppid)) descendants.add(row.pid);
    }
  } while (descendants.size !== previousSize);
  return rows.filter(row => descendants.has(row.pid));
}

function snapshot(pid) {
  if (process.platform === 'win32') throw Error('RSS collection currently supports macOS/Linux only');
  const rows = parsePs(execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,comm='], {encoding:'utf8'}));
  const processes = tree(rows, pid);
  if (!processes.some(row => row.pid === pid)) throw Error('Target process has exited');
  const rssMiB = processes.reduce((sum, row) => sum + row.rssKiB, 0) / 1024;
  return {
    time:new Date().toISOString(),
    pid,
    treeRssMiB:rssMiB,
    attributedRssMiB:rssMiB,
    processes,
    note:'RSS sum double-counts shared pages and does not measure total physical or GPU memory.'
  };
}

module.exports = {hashFile, prepareWorkspace, freePort, parsePs, tree, snapshot};
