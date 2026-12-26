/*
 * The host's half of editor/PROTOCOL.md: an application gives a front end (the Studio or the
 * Runner) its runs and its debugger over a pipe. Node only; link.js is the part that is not.
 *
 *   const adapter = require('@mchiver/basic-script/adapter');
 *   const link = await adapter.listen({
 *     path: adapter.pipeName(),            // then launch the front end with --pipe <link.path>
 *     runtime,                             // the live Runtime
 *     name, version,                       // of the application
 *     folder,                              // where the scripts are; a script's name is its path within it
 *     world,                               // the definitions of the host object
 *     createRuntime,                       // () => a new Runtime, for text the front end sends to run
 *     reload                               // (names) => the front end changed these files; see below
 *   });
 *   link.call('Button_Click', [], { event: 'click' });   // in place of runtime.call, so that it is seen
 *   link.setWorld(world);
 *   link.setRuntime(runtime);            // in place of the live one, after loading the scripts again
 *   await link.close();
 *
 * The front end sees as runs every runtime.run, call, create, adopt and invoke of an attached
 * Runtime, and get, set and setObject where they run a procedure (a Property's, say), what it asks
 * for itself, and the handlers of events that host objects raise.
 *
 * A Runtime has one debugger at a time. One the application made itself (runtime.debug()) holds
 * nothing while the link is there; close() puts it back, as it does for a Runtime that is no
 * longer the live one once its runs have ended.
 *
 * reload decides what a saved, created, renamed or deleted file means to the application. To take
 * the change now, it loads the folder into a new Runtime, runs its module code and returns it (or
 * a promise of it): that becomes the live one. Module variables start afresh; runs already going
 * finish on the old one. Returning nothing leaves things as they are; a throw is shown to the
 * person editing, and the old Runtime stays.
 */
'use strict';

const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { PROTOCOL, Link } = require('./link.js')(require('./index.js'));

/** A name for a pipe that nobody else has: on Unix, a socket in a folder only this user can open. */
function pipeName() {
  if (process.platform === 'win32') return '\\\\.\\pipe\\basic-script-' + crypto.randomBytes(12).toString('hex');
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-')), 'host.sock');
}

class PipeLink extends Link {
  constructor(options) {
    super(options);
    this.path = options.path;
    this.server = null;
    this._sockets = new Set();
    /*
     * options.maxMessage: the most characters of one message that are kept while its end has not
     * come. A front end that sends more is let go, and options.onError(error) is told, as it is of
     * a line that is no message. The text of unsaved files comes in one message, so the limit is
     * large where none is given: 64 million characters.
     */
    this.maxMessage = options.maxMessage > 0 ? options.maxMessage : 64 * 1000 * 1000;
  }

  _connected(socket) {
    const front = this.accept({
      send: function (message) { socket.write(JSON.stringify(message) + '\n'); },
      refuse: function (message) { socket.end(JSON.stringify(message) + '\n'); }
    });
    let buffered = '';
    this._sockets.add(socket);
    socket.setEncoding('utf8');
    socket.on('data', (text) => {
      const lines = (buffered + text).split('\n');
      buffered = lines.pop();
      if (buffered.length > this.maxMessage) {
        buffered = '';
        if (typeof this.options.onError === 'function') this.options.onError(new Error('The front end sent a message of more than ' + this.maxMessage + ' characters.'));
        socket.destroy();
        return;
      }
      lines.forEach((line) => {
        /* What the front end sends must not bring the application down. */
        try {
          const m = JSON.parse(line);
          if (m && typeof m === 'object') front.receive(m);
        } catch (error) {
          if (typeof this.options.onError === 'function') this.options.onError(error);
        }
      });
    });
    socket.on('error', function () {});          // 'close' follows
    socket.on('close', () => {
      this._sockets.delete(socket);
      front.gone();
    });
  }

  /** Closes the pipe, and gives the Runtime its own print back. */
  close() {
    super.close();
    this._sockets.forEach(function (socket) { socket.destroy(); });
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

/** Creates the pipe and waits for a front end on it. */
function listen(options) {
  const link = new PipeLink(options);
  link.server = net.createServer(function (socket) { link._connected(socket); });
  return new Promise(function (resolve, reject) {
    link.server.once('error', reject);
    link.server.listen(options.path, function () {
      link.server.removeListener('error', reject);
      if (process.platform !== 'win32') fs.chmodSync(options.path, 0o600);
      resolve(link);
    });
  });
}

module.exports = { PROTOCOL, listen, pipeName };
