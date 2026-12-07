'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame){
 contextBridge.exposeInMainWorld('FurnishProjectFolder',{
  choose:language=>ipcRenderer.invoke('furnish:choose-project-folder',language)
 });
 contextBridge.exposeInMainWorld('FurnishProjectFile',{
  choose:language=>ipcRenderer.invoke('furnish:choose-project-file',language)
 });
}
