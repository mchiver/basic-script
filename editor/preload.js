/* What the window may ask of the main process. Nothing else of Node or Electron reaches it. */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = function (name) {
  return function () { return ipcRenderer.invoke.apply(ipcRenderer, [name].concat(Array.from(arguments))); };
};

contextBridge.exposeInMainWorld('host', {
  read: invoke('file:read'),
  write: invoke('file:write'),
  stat: invoke('file:stat'),
  create: invoke('file:create'),
  rename: invoke('file:rename'),
  trash: invoke('file:trash'),
  reveal: invoke('file:reveal'),
  list: invoke('folder:list'),
  sources: invoke('folder:sources'),
  watch: function (folder, callback) {
    ipcRenderer.removeAllListeners('folder:changed');
    ipcRenderer.on('folder:changed', function () { callback(); });
    return ipcRenderer.invoke('folder:watch', folder);
  },
  chooseFiles: invoke('dialog:open'),
  chooseFolder: invoke('dialog:folder'),
  chooseSave: invoke('dialog:save'),
  ask: invoke('dialog:ask'),
  readSettings: invoke('settings:read'),
  writeSettings: invoke('settings:write'),
  paths: invoke('app:path'),
  runnerFolder: invoke('runner:folder'),
  pipe: {
    connect: invoke('pipe:connect'),
    send: function (message) { ipcRenderer.send('pipe:send', message); },
    close: function () { ipcRenderer.send('pipe:close'); },
    onMessage: function (callback) {
      ipcRenderer.on('pipe:message', function (event, message) { callback(message); });
    },
    onClose: function (callback) {
      ipcRenderer.on('pipe:closed', function () { callback(); });
    }
  },
  allowClose: function () { ipcRenderer.send('app:close-ok'); },
  onCommand: function (callback) {
    ipcRenderer.on('command', function (event, command, argument) { callback(command, argument); });
  }
});
