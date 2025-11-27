const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Add any IPC methods here if needed later
  platform: process.platform,
  isElectron: true,
});
