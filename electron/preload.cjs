/**
 * Electron预加载脚本
 * 安全地在渲染进程和主进程之间传递数据
 */

const { contextBridge, ipcRenderer } = require('electron');

// 暴露给渲染进程的API
contextBridge.exposeInMainWorld('electronAPI', {
  // 版本信息
  getVersion: () => '1.0.0',
  
  // 平台信息
  platform: process.platform,
  
  // 发送数据到主进程（主应用调用）
  sendOverlayData: (data) => {
    ipcRenderer.send('overlay-data', data);
  },
  
  // 接收来自主进程的数据（悬浮助手调用）
  onOverlayData: (callback) => {
    ipcRenderer.on('overlay-data-update', (event, data) => {
      callback(data);
    });
  },
  
  // 获取最新数据（悬浮助手启动时调用）
  getOverlayData: () => {
    return ipcRenderer.invoke('get-overlay-data');
  },
  
  // 检查更新（未来扩展用）
  checkForUpdates: () => {
    console.log('检查更新功能开发中...');
  }
});