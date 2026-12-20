/*
 * BasicScript access: the files and the programs of the machine, for scripts. Node only.
 *
 *   text = Files.Read("notes.txt")            the text of a file (UTF-8)
 *   Files.Write "notes.txt", text             writes a file, in place of what was there
 *   output = Programs.Run("git status")       runs a command and gives what it printed
 *
 * This file is apart from the engine: a host that wants its scripts to reach the machine
 * hands them these objects (see access/index.js); a host that does not, does not.
 *
 * Nothing is read, written or run before the host has allowed it: each call asks the gate
 * (Runtime.ask) with the kind "file.read", "file.write" or "program.run" and with the whole
 * path of the file, or the command as it will be run. A refusal is error 70 in the script.
 *
 * A name that is not a whole path is taken from the folder the host gave. Whole paths and
 * ".." are not refused here: the gate is told the path that results, and the host decides.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { exec, execFile } = require('child_process');

const BasicScript = require('..');

const err = BasicScript.err;

function folderOf(options) {
  return path.resolve(options && options.folder ? String(options.folder) : process.cwd());
}

function fullPath(folder, name) {
  const text = name === undefined || name === null ? '' : String(name);
  if (text.trim() === '' || text.indexOf('\0') >= 0) throw err(5, 'a file needs a name');
  return path.resolve(folder, text);
}

/** What Node says about a file, as the Visual Basic error a script knows. Errors of the engine pass. */
function fileError(e, full, missing) {
  if (e instanceof BasicScript.RuntimeError) return e;
  switch (e && e.code) {
    case 'ENOENT': return err(missing, full);
    case 'ENOTDIR': return err(76, full);
    case 'EISDIR': case 'EACCES': case 'EPERM': case 'EBUSY': return err(75, full);
    case 'ENOSPC': return err(61, full);
    default: return e;
  }
}

/**
 * The Files object for the scripts of one Runtime.
 * options.folder: where names that are not whole paths are taken from (the current folder if not given).
 */
function files(runtime, options) {
  const folder = folderOf(options);
  return Object.freeze({
    Read: function (name) {
      const full = fullPath(folder, name);
      return runtime.ask('file.read', full).then(function () {
        return fs.promises.readFile(full, 'utf8');
      }).catch(function (e) { throw fileError(e, full, 53); });
    },
    Write: function (name, text) {
      const full = fullPath(folder, name);
      const content = text === undefined || text === null ? '' : String(text);
      return runtime.ask('file.write', full).then(function () {
        return fs.promises.writeFile(full, content, 'utf8');
      }).then(function () { return undefined; }, function (e) { throw fileError(e, full, 76); });
    }
  });
}

const WINDOWS = process.platform === 'win32';

/** Stops a command and every program it started: the shell alone would leave them running. */
function stopTree(child) {
  if (child.pid === undefined) return;
  if (WINDOWS) {
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, function () {});
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (e) {
    child.kill('SIGKILL');
  }
}

/**
 * The Programs object for the scripts of one Runtime.
 * options.folder:  the folder a command runs in (the current folder if not given)
 * options.timeout: the most milliseconds a command may run before it is stopped (60000 if not given; 0 for no limit)
 */
function programs(runtime, options) {
  const folder = folderOf(options);
  const timeout = options && options.timeout !== undefined ? options.timeout : 60000;
  return Object.freeze({
    Run: function (command) {
      const line = command === undefined || command === null ? '' : String(command);
      if (line.trim() === '') throw err(5, 'a command is needed');
      return runtime.ask('program.run', line).then(function () {
        return new Promise(function (resolve, reject) {
          let stopped = false;
          let timer = null;
          /* Its own group of processes (not on Windows, which has taskkill for that), so that stopping it stops what it started. */
          const child = exec(line, { cwd: folder, windowsHide: true, maxBuffer: 16 * 1024 * 1024, detached: !WINDOWS }, function (error, stdout, stderr) {
            if (timer !== null) clearTimeout(timer);
            if (stopped) {
              reject(new Error('the program was stopped after ' + timeout + ' ms: ' + line));
              return;
            }
            if (!error) {
              resolve(stdout);
              return;
            }
            const said = String(stderr || '').trim().split(/\r?\n/)[0];
            if (typeof error.code === 'number') reject(new Error('the program ended with code ' + error.code + (said ? ': ' + said : '')));
            else reject(new Error('the program could not be run: ' + (said || error.message)));
          });
          if (timeout > 0) {
            timer = setTimeout(function () {
              stopped = true;
              stopTree(child);
            }, timeout);
          }
        });
      });
    }
  });
}

module.exports = { files, programs };
