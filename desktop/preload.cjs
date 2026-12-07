'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame){
 contextBridge.exposeInMainWorld('FurnishProjectFolder',{
  choose:(language,options)=>ipcRenderer.invoke('furnish:choose-project-folder',language,options)
 });
 contextBridge.exposeInMainWorld('FurnishProjectFile',{
  choose:language=>ipcRenderer.invoke('furnish:choose-project-file',language)
 });
}
