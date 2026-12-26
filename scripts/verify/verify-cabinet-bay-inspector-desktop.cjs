/* Production EXE, private workspace/cache; no writes to the source project. */
'use strict';
const {input:verificationInput,copyInput}=require('../lib/verification-inputs.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{_electron}=require('playwright');
const root=path.resolve(__dirname,'../..'),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
async function main(){
 const source=(process.env.FURNISH_VERIFY_SOURCE||verificationInput('projects/1601/archives/legacy-root-workspace.furnish.json',root)),before=hash(source),run=require('../lib/test-artifacts.cjs').scratchDirectory(path.join(root,'verification.noindex/playwright/cabinet-bay-inspector-')),isolated=path.join(run,'workspace');fs.mkdirSync(isolated);
 for(const name of ['index.html','src','styles','vendor','assets','projects/1601/assets'])copyInput(root,isolated,name);
 fs.mkdirSync(path.join(isolated,'scripts'));for(const name of require('../package-desktop.cjs').runtimeFiles)fs.copyFileSync(path.join(root,'scripts',name),path.join(isolated,'scripts',name));
 fs.mkdirSync(path.join(isolated,'projects'),{recursive:true});fs.copyFileSync(source,path.join(isolated,'projects/workspace.furnish.json'));
 const server=http.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const env={...process.env,FURNISH_DESKTOP_ROOT:isolated,FURNISH_DESKTOP_PROFILE:path.join(run,'cache'),FURNISH_PORT:String(port)};delete env.ELECTRON_RUN_AS_NODE;
 const desktop=await _electron.launch({executablePath:path.join(root,'release/Furnish-win32-x64/Furnish.exe'),env,timeout:60000}),errors=[];
 const ready=p=>p.waitForFunction(()=>typeof repositoryBooting!=='undefined'&&!repositoryBooting&&!!window.FurnishRepository);
 try{
  const p=await desktop.firstWindow();p.setDefaultTimeout(45000);p.on('dialog',dialog=>dialog.accept());p.on('pageerror',e=>errors.push(e.message));await ready(p);
  console.log('Desktop ready: '+run);const verify=new Function('return ('+fs.readFileSync(path.join(__dirname,'verify-cabinet-bay-inspector.browser.js'),'utf8')+'\n);')();const {checks}=await verify(p,{...require('../lib/browser-verification.cjs').configuration(),desktop:true,output:relative=>{const out=path.join(run,relative);fs.mkdirSync(path.dirname(out),{recursive:true});return out;}});
  assert.deepEqual(errors,[]);assert.equal(hash(source),before);
  fs.writeFileSync(path.join(run,'summary.json'),JSON.stringify({passed:true,desktop:true,sourceUnchanged:true,checks,errors},null,2));console.log('PASS cabinet bay inspector desktop: '+run);
 }finally{await desktop.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
