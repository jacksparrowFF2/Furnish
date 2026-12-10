'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { version } = require('../package.json');

function build(zip, out) {
  if (process.platform !== 'win32') throw Error('单文件 EXE 需要在 Windows 上构建。');
  if (!zip || !out) throw Error('用法：node scripts/package-windows-standalone.cjs <Windows 便携 ZIP> <输出 EXE>');
  zip = path.resolve(zip);
  out = path.resolve(out);
  if (!fs.statSync(zip).isFile()) throw Error('找不到 Windows 便携 ZIP。');
  if (path.extname(out).toLowerCase() !== '.exe' || fs.existsSync(out)) throw Error('请指定一个尚不存在的输出 EXE。');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('应用版本必须使用三段数字。');

  const compiler = path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const temporary = out + '.' + randomUUID();
  const metadata = temporary + '.cs';
  const binary = temporary + '.exe';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(metadata, `using System.Reflection;
[assembly: AssemblyTitle("Furnish")]
[assembly: AssemblyProduct("Furnish")]
[assembly: AssemblyVersion("${version}.0")]
[assembly: AssemblyFileVersion("${version}.0")]
[assembly: AssemblyInformationalVersion("${version}")]
`);
  try {
    execFileSync(compiler, [
      '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
      '/reference:System.Windows.Forms.dll', '/reference:System.IO.Compression.dll',
      '/reference:System.IO.Compression.FileSystem.dll',
      '/win32icon:' + path.join(__dirname, '../assets/icons/furnish.ico'),
      '/resource:' + zip + ',Furnish.Payload.zip,private',
      '/out:' + binary, metadata, path.join(__dirname, 'windows-standalone.cs'),
    ], { stdio: 'inherit', windowsHide: true });
    fs.copyFileSync(binary, out, fs.constants.COPYFILE_EXCL);
  } finally {
    fs.rmSync(metadata, { force: true });
    fs.rmSync(binary, { force: true });
  }
  console.log('Standalone ready: ' + out);
}

try {
  build(...process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
