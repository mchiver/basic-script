/* What the window a program with forms runs in may ask of the main process: its messages, to and from the window that started it. */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('runHost', {
  post: function (message) { ipcRenderer.send('run:out', message); },
  onMessage: function (callback) {
    ipcRenderer.on('run:in', function (event, message) { callback(message); });
  }
});
