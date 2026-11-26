const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spikeApi', {
  saveTextPng: (id, bytes) => ipcRenderer.invoke('save-text-png', id, bytes),
});
