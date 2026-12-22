'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame){
 contextBridge.exposeInMainWorld('FurnishDXFEditor',{
  exportDwg:set=>ipcRenderer.invoke('furnish:export-dwg',set),
  open:raw=>ipcRenderer.invoke('furnish:edit-dxf',raw),
  read:token=>ipcRenderer.invoke('furnish:read-edited-dxf',token)
 });
 contextBridge.exposeInMainWorld('FurnishProjectFolder',{
  choose:(language,options)=>ipcRenderer.invoke('furnish:choose-project-folder',language,options)
 });
 contextBridge.exposeInMainWorld('FurnishProjectFile',{
  choose:language=>ipcRenderer.invoke('furnish:choose-project-file',language)
 });
}
