/*
 * The main process: the window, the menu, files and settings. Everything the window may do
 * outside itself goes through the handlers below, by the names preload.js gives it.
 *
 * With --runner the window is the Runner's (src/runner.js): a console, no editor. --folder <path>
 * says what it runs when no host launched it.
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const net = require('net');
const path = require('path');

const SOURCE = /\.(bas|cls|bs)$/i;
const SKIP = new Set(['node_modules', '.git']);
const settingsFile = function () { return path.join(app.getPath('userData'), 'settings.json'); };
let win = null;
let closing = false;
let pipe = null;
let watcher = null;

/* A host application launches the editor with --pipe <name> (PROTOCOL.md). */
const pipeAt = process.argv.indexOf('--pipe');
const pipeName = pipeAt >= 0 ? process.argv[pipeAt + 1] : null;
/* The most that is kept of a message the host has not finished: the number adapter.js has for the other side. */
const MAX_MESSAGE = 64 * 1000 * 1000;
const RUNNER = process.argv.includes('--runner');
const folderAt = process.argv.indexOf('--folder');
const runnerFolder = folderAt >= 0 && process.argv[folderAt + 1] ? path.resolve(process.argv[folderAt + 1]) : null;

/* ---- files ----------------------------------------------------------------------- */

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return fallback;
  }
}

/** Lines end with "\n" in the editor; the file keeps whichever the user's file used. */
function writeText(file, text, eol) {
  fs.writeFileSync(file, eol === 'crlf' ? text.replace(/\n/g, '\r\n') : text, 'utf8');
}

function listFolder(folder) {
  return fs.readdirSync(folder, { withFileTypes: true })
    .filter(function (e) { return !e.name.startsWith('.') && !SKIP.has(e.name) && (e.isDirectory() || SOURCE.test(e.name)); })
    .map(function (e) { return { name: e.name, path: path.join(folder, e.name), dir: e.isDirectory() }; })
    .sort(function (a, b) { return a.dir === b.dir ? a.name.localeCompare(b.name) : (a.dir ? -1 : 1); });
}

/** Every source file under a folder, for what the editor knows of the whole program. */
function sourcesUnder(folder, depth) {
  let found = [];
  listFolder(folder).forEach(function (e) {
    if (!e.dir && SOURCE.test(e.name)) found.push(e.path);
    else if (depth > 0) found = found.concat(sourcesUnder(e.path, depth - 1));
  });
  return found;
}

function register() {
  ipcMain.handle('file:read', function (event, file) {
    const raw = fs.readFileSync(file, 'utf8');
    return { path: file, text: raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n'), eol: raw.indexOf('\r\n') >= 0 ? 'crlf' : 'lf', mtime: fs.statSync(file).mtimeMs };
  });
  ipcMain.handle('file:write', function (event, file, text, eol) {
    writeText(file, text, eol);
    return fs.statSync(file).mtimeMs;
  });
  ipcMain.handle('file:stat', function (event, file) {
    try {
      return fs.statSync(file).mtimeMs;
    } catch (error) {
      return null;
    }
  });
  ipcMain.handle('file:create', function (event, file, content) {
    fs.writeFileSync(file, content || '', { flag: 'wx' });
    return file;
  });
  ipcMain.handle('file:rename', function (event, from, to) {
    if (fs.existsSync(to)) throw new Error('There is a file of that name already.');
    fs.renameSync(from, to);
    return to;
  });
  ipcMain.handle('file:trash', async function (event, file) {
    await shell.trashItem(file);
  });
  ipcMain.handle('file:reveal', function (event, file) {
    shell.showItemInFolder(file);
  });
  ipcMain.handle('folder:list', function (event, folder) {
    return listFolder(folder);
  });
  ipcMain.handle('folder:sources', function (event, folder) {
    return sourcesUnder(folder, 4).slice(0, 500);
  });
  /* One folder at a time. A burst of events is told once. */
  ipcMain.handle('folder:watch', function (event, folder) {
    if (watcher) watcher.close();
    watcher = null;
    let timer = null;
    try {
      watcher = fs.watch(folder, { recursive: true }, function () {
        clearTimeout(timer);
        timer = setTimeout(function () { toWindow('folder:changed'); }, 200);
      });
      watcher.on('error', function (error) { console.error('Watching the folder:', error.message); });
    } catch (error) {
      console.error('The folder cannot be watched:', error.message);      // the window looks when it gets the focus
    }
  });
  ipcMain.handle('dialog:open', async function () {
    const result = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'BASIC', extensions: ['bas', 'cls', 'bs'] }, { name: 'All files', extensions: ['*'] }] });
    return result.canceled ? [] : result.filePaths;
  });
  ipcMain.handle('dialog:folder', async function () {
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : result.filePaths[0];
  });
  ipcMain.handle('dialog:save', async function (event, suggested) {
    const result = await dialog.showSaveDialog(win, { defaultPath: suggested, filters: [{ name: 'BASIC', extensions: ['bas'] }, { name: 'All files', extensions: ['*'] }] });
    return result.canceled ? null : result.filePath;
  });
  ipcMain.handle('dialog:ask', async function (event, options) {
    const result = await dialog.showMessageBox(win, { type: 'question', noLink: true, cancelId: options.cancel, defaultId: 0, buttons: options.buttons, message: options.message, detail: options.detail });
    return result.response;
  });
  ipcMain.handle('settings:read', function () { return readJson(settingsFile(), {}); });
  ipcMain.handle('settings:write', function (event, value) {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(value, null, 2));
  });
  ipcMain.handle('app:path', function () { return { home: app.getPath('home'), docs: app.getPath('documents'), sep: path.sep }; });
  ipcMain.handle('runner:folder', function () { return runnerFolder; });
  ipcMain.handle('pipe:connect', function () { return connectPipe(); });
  ipcMain.on('pipe:send', function (event, message) { if (pipe) pipe.write(JSON.stringify(message) + '\n'); });
  ipcMain.on('pipe:close', function () { if (pipe) pipe.end(); });
  ipcMain.handle('run:start', function () { return startProgram(); });
  ipcMain.on('run:in', function (event, message) {
    if (runWindow && win && event.sender === win.webContents) runWindow.webContents.send('run:in', message);
  });
  ipcMain.on('run:out', function (event, message) {
    if (runWindow && event.sender === runWindow.webContents) toWindow('run:out', message);
  });
  ipcMain.on('run:stop', function () { endProgram(); });
  ipcMain.on('app:close-ok', function () {
    closing = true;
    if (win) win.close();
  });
}

/* ---- the pipe to a host ---------------------------------------------------------------- */

function toWindow(channel, value) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, value);
}

/** Connects when the window is ready to hear: false when there is no host. Messages are lines of JSON. */
function connectPipe() {
  if (!pipeName || pipe) return false;
  let buffered = '';
  let letGo = null;          // why this side ended the connection, to be said in the window
  const socket = pipe = net.connect(pipeName);
  socket.setEncoding('utf8');
  socket.on('data', function (text) {
    /* What has no end of line yet is only kept: a long message arrives in many pieces. */
    if (text.indexOf('\n') < 0) {
      buffered += text;
    } else {
      const lines = (buffered + text).split('\n');
      buffered = lines.pop();
      lines.forEach(function (line) {
        let message = null;
        try { message = JSON.parse(line); } catch (error) { console.error('Not a message from the host:', line.slice(0, 200)); }
        if (message && typeof message === 'object') toWindow('pipe:message', message);
      });
    }
    /* No more of an unfinished message is kept than the application keeps of ours (adapter.js). */
    if (buffered.length > MAX_MESSAGE) {
      buffered = '';
      letGo = 'The application sent a message of more than ' + MAX_MESSAGE + ' characters, and was let go.';
      socket.destroy();
    }
  });
  socket.on('error', function (error) { console.error('The pipe to the host:', error.message); });
  socket.on('close', function () {
    if (pipe === socket) pipe = null;
    toWindow('pipe:closed', letGo);
  });
  return true;
}

/* ---- a program with forms ------------------------------------------------------------- */

let runWindow = null;        // the window a program with forms runs in; never shown
let formWindows = [];        // the windows of its forms

/** Ends the program: its window goes, and its forms' windows with it. */
function endProgram() {
  const ending = runWindow;
  const forms = formWindows;
  runWindow = null;
  formWindows = [];
  forms.forEach(function (form) { if (!form.isDestroyed()) form.destroy(); });
  if (ending && !ending.isDestroyed()) ending.destroy();
}

/** Starts the window a program with forms runs in; the promise is kept when it can take the program. */
function startProgram() {
  endProgram();
  const running = runWindow = new BrowserWindow({
    show: false, title: 'BasicScript program',
    webPreferences: { preload: path.join(__dirname, 'run-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
  });
  // The only windows it may open are those of its forms: empty pages, which it draws in.
  running.webContents.setWindowOpenHandler(function (details) {
    if (details.url !== 'about:blank') return { action: 'deny' };
    return {
      action: 'allow',
      overrideBrowserWindowOptions: { show: true, autoHideMenuBar: true, minWidth: 200, minHeight: 120, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } }
    };
  });
  running.webContents.on('did-create-window', function (form) {
    form.removeMenu();
    formWindows.push(form);
    form.webContents.setWindowOpenHandler(function () { return { action: 'deny' }; });
    form.webContents.on('will-navigate', function (event) { event.preventDefault(); });
    form.on('closed', function () { formWindows = formWindows.filter(function (other) { return other !== form; }); });
  });
  running.webContents.on('will-navigate', function (event) { event.preventDefault(); });
  running.webContents.on('render-process-gone', function () {
    if (runWindow !== running) return;
    toWindow('run:out', { type: 'failed', kind: 'other', errors: [{ message: 'The window the program ran in was lost.' }] });
    endProgram();
  });
  return new Promise(function (resolve, reject) {
    running.webContents.once('did-finish-load', function () { resolve(true); });
    running.loadFile(path.join(__dirname, 'renderer', 'run.html')).catch(reject);
  });
}

/* ---- window and menu ------------------------------------------------------------------ */

function send(command, argument) {
  if (win && !win.isDestroyed()) win.webContents.send('command', command, argument);
}

function menu() {
  const item = function (label, command, accelerator, extra) {
    return Object.assign({ label: label, accelerator: accelerator, click: function () { send(command); } }, extra || {});
  };
  const mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    {
      label: '&File', submenu: [
        item('&New File', 'file.new', 'CmdOrCtrl+N'),
        item('New For&m…', 'form.new'),
        item('New Con&trol…', 'control.new'),
        item('&Open File…', 'file.open', 'CmdOrCtrl+O'),
        item('Open &Folder…', 'folder.open', 'CmdOrCtrl+Alt+O'),
        { type: 'separator' },
        item('&Save', 'file.save', 'CmdOrCtrl+S'),
        item('Save &As…', 'file.saveAs', 'CmdOrCtrl+Shift+S'),
        item('Save A&ll', 'file.saveAll', 'CmdOrCtrl+Alt+S'),
        { type: 'separator' },
        item('&Close Tab', 'tab.close', 'CmdOrCtrl+W'),
        item('&Settings…', 'settings.open', 'CmdOrCtrl+,'),
        { type: 'separator' },
        mac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: '&Edit', submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
        { type: 'separator' },
        item('&Find…', 'edit.find', 'CmdOrCtrl+F', { registerAccelerator: false }),
        item('&Replace…', 'edit.replace', 'CmdOrCtrl+H', { registerAccelerator: false }),
        item('Find in &Files…', 'search.files', 'CmdOrCtrl+Shift+F'),
        { type: 'separator' },
        item('&Format Document', 'edit.format', 'Shift+Alt+F', { registerAccelerator: false }),
        item('&Toggle Comment', 'edit.comment', 'CmdOrCtrl+/', { registerAccelerator: false }),
        item('Rename &Symbol…', 'edit.rename', 'F2')
      ]
    },
    {
      label: '&Go', submenu: [
        item('Go to &Line…', 'go.line', 'CmdOrCtrl+G'),
        item('Go to &Symbol in File…', 'go.symbol', 'CmdOrCtrl+Shift+O'),
        item('Go to &Definition', 'go.definition', 'F12', { registerAccelerator: false }),
        item('Find All &References', 'go.references', 'Shift+F12'),
        item('Go to &File…', 'go.file', 'CmdOrCtrl+P'),
        { type: 'separator' },
        item('&Next Problem', 'go.nextProblem', 'F8'),
        item('&Previous Problem', 'go.previousProblem', 'Shift+F8'),
        { type: 'separator' },
        item('Next Tab', 'tab.next', 'CmdOrCtrl+PageDown'),
        item('Previous Tab', 'tab.previous', 'CmdOrCtrl+PageUp')
      ]
    },
    {
      label: '&Run', submenu: [
        item('&Run Program', 'run.start', 'F5'),
        item('Run &Current File Only', 'run.file', 'CmdOrCtrl+F5'),
        item('Run &Procedure…', 'run.procedure'),
        item('&Stop', 'run.stop', 'Shift+F5'),
        { type: 'separator' },
        item('Toggle &Breakpoint', 'debug.toggle', 'F9'),
        item('Remove All Breakpoints', 'debug.clear'),
        item('Step &Over', 'debug.stepOver', 'F10'),
        item('Step &Into', 'debug.stepInto', 'F11'),
        item('Step O&ut', 'debug.stepOut', 'Shift+F11'),
        item('P&ause', 'debug.pause', 'F6'),
        { type: 'separator' },
        item('&Check Program', 'run.check', 'F7'),
        item('&Clear Output', 'output.clear')
      ]
    },
    {
      label: '&View', submenu: [
        item('Command &Palette…', 'palette.open', 'CmdOrCtrl+Shift+P'),
        { type: 'separator' },
        item('&Explorer', 'view.explorer', 'CmdOrCtrl+Shift+E'),
        item('&Outline', 'view.outline', 'CmdOrCtrl+Shift+U'),
        item('&Reference', 'view.reference', 'CmdOrCtrl+Shift+R'),
        item('&Problems', 'view.problems', 'CmdOrCtrl+Shift+M'),
        item('O&utput', 'view.output', 'CmdOrCtrl+Shift+Y'),
        item('Toggle &Sidebar', 'view.sidebar', 'CmdOrCtrl+B'),
        { type: 'separator' },
        item('Zoom &In', 'view.zoomIn', 'CmdOrCtrl+=', { registerAccelerator: false }),
        item('Zoom &Out', 'view.zoomOut', 'CmdOrCtrl+-', { registerAccelerator: false }),
        item('&Reset Zoom', 'view.zoomReset', 'CmdOrCtrl+0'),
        item('Toggle &Theme', 'view.theme'),
        { type: 'separator' },
        { role: 'toggleDevTools' }, { role: 'togglefullscreen', accelerator: 'CmdOrCtrl+Shift+F11' }
      ]
    },
    {
      label: '&Help', submenu: [
        item('Language &Reference', 'help.reference', 'F1'),
        item('&About', 'help.about')
      ]
    }
  ]);
}

function runnerMenu() {
  const item = function (label, command, accelerator) {
    return { label: label, accelerator: accelerator, click: function () { send(command); } };
  };
  const mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: '&File', submenu: [item('Open &Folder…', 'folder.open', 'CmdOrCtrl+O'), { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { label: '&Edit', submenu: [{ role: 'copy' }, { role: 'selectAll' }] },
    { label: '&Run', submenu: [item('&Run', 'run.start', 'F5'), item('&Stop', 'run.stop', 'Shift+F5'), item('&Clear Output', 'output.clear')] },
    { label: '&View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'toggleDevTools' }, { role: 'togglefullscreen' }] }
  ]);
}

function open() {
  win = new BrowserWindow({
    width: RUNNER ? 800 : 1280, height: RUNNER ? 560 : 820, minWidth: RUNNER ? 360 : 640, minHeight: RUNNER ? 240 : 420, show: false, title: RUNNER ? 'BasicScript Runner' : 'BasicScript Editor',
    backgroundColor: '#1e1f22',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  win.setMenuBarVisibility(true);
  win.loadFile(path.join(__dirname, 'renderer', RUNNER ? 'runner.html' : 'index.html'));
  // "ready-to-show" waits for a first frame, which does not always come (seen under Wayland): the page having loaded will do.
  const show = function () { if (win && !win.isDestroyed() && !win.isVisible()) win.show(); };
  win.once('ready-to-show', show);
  win.webContents.once('did-finish-load', show);
  // Dirty tabs get their question first: the window asks, and answers app:close-ok when it may go.
  win.on('close', function (event) {
    if (closing || RUNNER) return;          // the Runner has nothing to save
    event.preventDefault();
    send('app.closing');
  });
  win.on('closed', function () { win = null; endProgram(); });
  // Links never take the editor's window anywhere.
  win.webContents.setWindowOpenHandler(function (details) {
    if (/^https?:/.test(details.url)) shell.openExternal(details.url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', function (event) { event.preventDefault(); });
}

app.whenReady().then(function () {
  register();
  Menu.setApplicationMenu(RUNNER ? runnerMenu() : menu());
  open();
  app.on('activate', function () { if (!BrowserWindow.getAllWindows().length) open(); });
});

app.on('window-all-closed', function () { app.quit(); });
