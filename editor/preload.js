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
      // With a reason when this side ended the connection itself, and with none when the host did.
      ipcRenderer.on('pipe:closed', function (event, reason) { callback(reason || undefined); });
    }
  },
  // A program with forms: it runs in a window of its own, which the main process makes and ends.
  program: {
    start: invoke('run:start'),
    send: function (message) { ipcRenderer.send('run:in', message); },
    stop: function () { ipcRenderer.send('run:stop'); },
    onMessage: function (callback) {
      ipcRenderer.removeAllListeners('run:out');
      ipcRenderer.on('run:out', function (event, message) { callback(message); });
    }
  },
  allowClose: function () { ipcRenderer.send('app:close-ok'); },
  onCommand: function (callback) {
    ipcRenderer.on('command', function (event, command, argument) { callback(command, argument); });
  }
});
