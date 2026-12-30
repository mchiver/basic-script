# Front end ↔ host protocol (draft)

**Status: draft, 2026-12-22.** The Runner is `src/runner.js`. Built in `../link.js` (the host, with `../adapter.js` for the pipe and `src/page-link.js` for the same page) and `src/host-link.js` (the front end). Agreed design is in the document "Studio notes" of the project's Context folder in Consensus ("Decisions the user made"); this turns it into messages. The draft's open points were decided on 2026-12-22.

## Who talks to whom

- **Host**: the application that owns the live host object and runs the scripts. Embedded, it is the same process as the front end. Connected, it is another process with a small adapter (shipped with the runtime package).
- **Front end**: the Studio (editor, debugger) or the Runner (console, debug messages). The host launches it with `--pipe <name>` (a Unix socket on Linux and macOS, a named pipe on Windows; no open port). Started without `--pipe`, a front end has no host and runs programs in its own worker (`src/worker.js`).
- **The host listens, the front end connects.** The host creates the pipe before it launches the front end.

The same messages are used embedded; there the transport is function calls (or a `MessageChannel`) instead of the pipe. The messages below are the messages of `src/worker.js` with a `run` id added, so that the host can have several runs at once, plus the parts a worker never needed: a handshake, definitions, where scripts live, and runs that the host starts.

## Transport

UTF-8 JSON, one message per line (`\n`). `JSON.stringify` never writes a raw newline, so a line is a message. Every message is an object with a `type`. A message with a type the receiver does not know is ignored, never an error, so that either side can grow first.

The host keeps no more of an unfinished message than its limit (`maxMessage` of `adapter.listen`, 64 million characters where none is given), and lets go of a front end that sends more. The Studio and the Runner keep as much of a message the host has not finished (64 million characters), let go of a host that sends more, and say so in the output.

## Handshake

```
front → host   { type: 'hello', protocol: 1, role: 'studio' | 'runner', pauseOnError }
host → front   { type: 'welcome', protocol: 1, host: { name, version }, folder, world, forms }
```

- If the protocols differ, the host sends `{ type: 'refused', message }` and closes. The versions must match exactly: a lower one is not served, and `message` says which side is older (decided 2026-12-22; to be looked at again when there is a version 2).
- `folder` is where the scripts are. Scripts are files in a folder, and nothing else (decided 2026-12-22): the front end opens it as it does any folder, and the host reads it. A script's name, in every message, is its path within the folder, with `/` (`forms/Main.bas`), and the host loads it under that name.
- `world` is the host's definitions in the format `src/host-api.js` checks (`{ globals, types }`; `normalize` turns it into what `Project.setWorld` takes). The host may send a new one at any time: `{ type: 'world', world }`. Problems found in it (`normalize` gives them) are shown by the front end.
- `forms: true` says that the host has forms: its Runtime was made by BasicScript's forms runtime (`docs/reference/forms.md`), so `Page` and `Control` blocks stand on the default palette of controls. The link says it by itself. A host that does not say it has no forms: the front end then marks a `Page` or `Control` block as the mistake the host would find in it, and shows no designer. The host draws its forms itself, where it gives them a place; the front end never draws them. While the front end holds a run, the link has the host's forms take no clicks and no keys.

The Runner has no editor, so it ignores `world` and `forms`.

## Runs

A **run** is one execution of a program. Every message about a run carries `run`, an id the host chooses (a string or a number, unique for the life of the connection).

### Started by the host

When an application event fires, or the host starts a script for any other reason:

```
host → front   { type: 'started', run, cause: 'event' | 'request', call, event? }
```

`call` is the procedure that was called. The front end shows output and debug state under this run.

### Started by the front end (F5 with a host)

```
front → host   { type: 'run', request, call, optional, maxSteps, maxMs, pauseOnError, breakpoints: { script: [line] }, files? }
host → front   { type: 'started', run, cause: 'request', request, call }
```

`files` is sent when the Studio runs text that is not saved (unsaved edits, or Ctrl+F5, which runs one file alone). If the host cannot run at that moment it answers `{ type: 'declined', request, message }`. Text sent in `files` is run **for that run only** (decided 2026-12-22): the host's saved scripts do not change, and its events are not affected. It is loaded apart from the live handlers, so it starts with fresh module variables and does not see theirs. The host may still answer `declined`.

### While a run is going

```
host → front   { type: 'print', run, lines: [text] }
               { type: 'done', run, ms, stopped? }
               { type: 'failed', run, kind: 'compile' | 'runtime' | 'other', errors: [{ script, line, column, message, number? }], stack }
front → host   { type: 'stop', run }
```

`print` and `failed` are as in `src/worker.js`; `done` gains `stopped`. A run ends with exactly one `done` or `failed`.

`stop` ends **that run only**: other runs, held ones included, go on, and module variables are kept (decided 2026-12-22). It works whether the run is executing, waiting or held. A stopped run ends with `{ type: 'done', run, ms, stopped: true }`, not `failed`. A `stop` for a run that has already ended is ignored.

In the engine, `stop` is the `signal` given to `call()` or `run()`, and the `run` of `print` is the `run` given to them, which `host.print` gets back.

## The debugger

Breakpoints belong to the connection, not to a run: they apply to every run, including ones the host starts later.

```
front → host   { type: 'breakpoints', script, lines }               the breakpoints of one file, from now on
front → host   { type: 'pauseOnError', value }                      also given in `hello`
host → front   { type: 'breakpoints', script, asked, used }         where they ended up (a line with no statement moves down)
host → front   { type: 'paused', run, reason, script, line, stack, error }
               { type: 'resumed', run }
front → host   { type: 'debug', run, action: 'resume' | 'stepInto' | 'stepOver' | 'stepOut' | 'pause' }
               { type: 'ask', run, id, what: 'variables' | 'expand' | 'lookup', frame, ref, name }       only while that run is paused
host → front   { type: 'answer', run, id, result }
```

All as in `src/worker.js`, with `run`. Notes:

- `reason` `'stop'` is a `Stop` statement in the script. A front end with no debugger (the Runner, or a workbench with it switched off) answers it with `resume` at once.
- In the engine this is `runtime.debug({ each: true })`: each `Pause` says its `run` and is resumed or stepped on its own, and `pause` with a `run` is `debug.pause(run)`. A run can have two threads held (a handler it started, and then itself): the host reports them one after the other, so that the front end sees one pause per run.
- **The host keeps running while a run is held.** Only the held run's thread waits (`Debugger` in `engine/vm.js`). The protocol never blocks the host; what the host does in that time (for example a second firing of the same event) is its own business, and the second firing is simply another `started` with another `run`.
- Several runs may be held at once. The front end shows each; `debug` and `ask` name the run.
- `ask` for a run that is not held is answered with `result: null`.
- A held run has no timeout in the protocol. **When the pipe closes** (the front end quits, crashes or loses the connection), the host stops every held run, as `stop` does, and drops the breakpoints and pause on error (decided 2026-12-22). Runs that are not held go on, and are not held after that. No "release all" message is needed.

## Changed files

```
front → host   { type: 'changed', names }                     these files of the folder were saved, created, renamed or deleted, here or by another program
host → front   { type: 'reloaded' }
               { type: 'reload-failed', kind, errors, stack? }     as in 'failed'; the old scripts go on
```

**The host decides when a change takes effect** (decided 2026-12-22), and sends neither answer if it does nothing. A host that reloads at once starts with fresh module variables; runs already going finish on the old scripts. A `run` sent after `changed` waits for the reload.

## Not covered yet

- Calls from a script into the host (the host object's functions and events): these run inside the host and need no message; only their definitions travel, in `world`.
- Connection loss: the front end shows "Host disconnected", keeps the text, and goes back to having no host (the world empties). The host treats a closed pipe as in "The debugger".
- Security: the pipe is reachable only by the user that owns it (socket file mode `0600`; the named pipe's default access list). Any process that can connect can run code in the host, so the host must create the pipe in a place other users cannot write to.

## What this changes in the code (later)

- `src/worker.js` keeps its messages and gains a `run` field (a constant when only one run exists), so the Studio's own worker is the first implementation of the protocol, with no pipe.
- `src/main.js` stops talking to `app.worker` directly and talks to a **run source** with two backends: the local worker, and the pipe.
- The host-side adapter (in the runtime package) implements the host half of this document on top of `Runtime` and its `debug()`.
