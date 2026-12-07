/* Same-origin loopback archive API. Paths change only through explicit settings. */
'use strict';
const Files=require('./workspace-files.cjs'),C=require('../src/core/repository-core.js'),digest=Files.digest;
const projectModels=require('./project-models.cjs');
const workspaceRequestLimit=128e6;
function create(root){
 const files=Files.create(root),{read,write,recover,recoveries}=files;
 async function handle(req,res){
  const route=req.url.split('?')[0];if(!route.startsWith('/api/furnish/'))return false;
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  try{
   // No CORS; reject cross-site writes and DNS-rebinding hosts, even on loopback.
   const host=req.headers.host||'',origin=req.headers.origin;
   if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)||origin&&origin!=='http://'+host||req.headers['sec-fetch-site']==='cross-site')throw Object.assign(Error('仅允许本机同源访问'),{status:403});
   if(req.method==='GET'&&route==='/api/furnish/project-models'){reply(200,projectModels.browser(root));return true;}
   if(req.method==='GET'&&route==='/api/furnish/projects/new'){
    const query=new URL(req.url,'http://localhost').searchParams;
    reply(200,files.availableProjectName(query.get('date'),query.get('directory')));return true;
   }
   if(req.method==='GET'&&route==='/api/furnish/projects'){
    reply(200,projectModels.locations(root).map(({label,planId,directory})=>({name:label,planId,directory})));return true;
   }
   if(req.method==='GET'&&route==='/api/furnish/workspace'){reply(200,{...read(),storage:files.info({inspect:false}),validatedWorkspace:true,supportedWorkspaceVersions:C.workspaceVersions});return true;}
   if(req.method==='GET'&&route==='/api/furnish/recoveries'){reply(200,recoveries());return true;}
   if(req.method==='GET'&&route==='/api/furnish/storage'){reply(200,files.info());return true;}
   if(req.method==='GET'&&route==='/api/furnish/backups'){reply(200,files.backups());return true;}
   if(req.method==='GET'&&route.startsWith('/api/furnish/backups/')){reply(200,files.getBackup(route.slice('/api/furnish/backups/'.length)));return true;}
   const history=/^\/api\/furnish\/case-history\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/.exec(route)?.slice(1).map(value=>value===undefined?value:decodeURIComponent(value));
   if(history&&req.method==='GET'){
    const [plan,design,version]=history;
    reply(200,version?files.caseVersion(plan,design,version):files.caseVersions(plan,design));return true;
   }
   if(!['PUT','POST'].includes(req.method))throw Object.assign(Error('不支持的请求'),{status:405});
   if(req.headers['content-type']!=='application/json'||req.headers['x-furnish-request']!=='workspace-v1')throw Object.assign(Error('无效的保存请求'),{status:403});
   function checkWorkspace(){
    const expected=req.headers['x-furnish-workspace'];
    if(expected&&expected!==encodeURIComponent(files.info({inspect:false}).file))throw Object.assign(Error('本地服务已打开另一个工作区，请刷新窗口'),{status:409});
   }
   checkWorkspace();
   const savesWorkspace=route==='/api/furnish/workspace'&&req.method==='PUT'||['/api/furnish/recoveries','/api/furnish/projects/create'].includes(route)&&req.method==='POST';
   const limit=savesWorkspace?workspaceRequestLimit:64e6;
   const tooLarge=()=>Object.assign(Error(`工作区上限 ${limit/1e6} MB`),{status:413});
   if(Number(req.headers['content-length'])>limit)throw tooLarge();
   let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw tooLarge();chunks.push(chunk);}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   checkWorkspace();
   if(history&&!history[2]&&req.method==='POST')reply(200,files.saveCaseVersion(history[0],history[1],body.baseRevision));
   else if(route==='/api/furnish/workspace'&&req.method==='PUT')reply(200,write(body.workspace,body.baseRevision));
   else if(route==='/api/furnish/recoveries'&&req.method==='POST')reply(200,recover(body.workspace));
   else if(route==='/api/furnish/storage'&&req.method==='POST')reply(200,files.setLocation(body.directory,body.baseRevision));
   else if(route==='/api/furnish/projects/open'&&req.method==='POST')reply(200,files.openProject(body.directory,body.baseRevision));
   else if(route==='/api/furnish/projects/create'&&req.method==='POST'){
    if(!req.headers['x-furnish-workspace'])throw Object.assign(Error('当前工作区尚未就绪，请刷新后重试'),{status:409});
    reply(201,files.createProject(body));
   }
   else if(route==='/api/furnish/projects/rename'&&req.method==='POST'){
    if(!req.headers['x-furnish-workspace'])throw Object.assign(Error('当前工作区尚未就绪，请刷新后重试'),{status:409});
    reply(200,files.renameProject(body.name,body.expectedName,body.baseRevision));
   }
   else if(route==='/api/furnish/restore'&&req.method==='POST')reply(200,files.restore(body.id,body.baseRevision));
   else reply(404,{error:'接口不存在'});
  }catch(e){reply(e.status||400,{error:e.message,...(e.code==='WORKSPACE_VERSION_UNSUPPORTED'?{code:e.code,supportedWorkspaceVersions:e.supportedWorkspaceVersions}:{})});}return true;
 }
 return {handle,...files};
}
module.exports={create,digest};
