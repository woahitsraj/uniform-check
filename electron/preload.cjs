const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uniform', {
  get: () => ipcRenderer.invoke('settings:get'),
  save: (settings) => ipcRenderer.invoke('settings:save', settings),
  test: (settings) => ipcRenderer.invoke('announcement:test', settings),
  voices: () => ipcRenderer.invoke('voices:list'),
  stop: () => ipcRenderer.invoke('announcement:stop'),
  onStatus: (callback) => {
    const listener = (_, status) => callback(status);
    ipcRenderer.on('status', listener);
    return () => ipcRenderer.removeListener('status', listener);
  }
});
