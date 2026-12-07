'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame){
 contextBridge.exposeInMainWorld('FurnishProjectFolder',{
  choose:()=>ipcRenderer.invoke('furnish:choose-project-folder')
 });
 contextBridge.exposeInMainWorld('FurnishProjectFile',{
  choose:language=>ipcRenderer.invoke('furnish:choose-project-file',language)
 });
}
