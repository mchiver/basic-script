# Front end ↔ host protocol (draft)

**Status: draft, 2026-12-22. Nothing here is built.** Agreed design is in NOTES.md ("Decisions the user made"); this turns it into messages. Items marked **(open)** are not decided.

## Who talks to whom

- **Host**: the application that owns the live host object and runs the scripts. Embedded, it is the same process as the front end. Connected, it is another process with a small adapter (shipped with the runtime package).
- **Front end**: the Studio (editor, debugger) or the Runner (console, debug messages). The host launches it with `--pipe <name>` (a Unix socket on Linux and macOS, a named pipe on Windows; no open port). Started without `--pipe`, a front end has no host and runs programs in its own worker (`src/worker.js`).
- **The host listens, the front end connects.** The host creates the pipe before it launches the front end.

The same messages are used embedded; there the transport is function calls (or a `MessageChannel`) instead of the pipe. The messages below are the messages of `src/worker.js` with a `run` id added, so that the host can have several runs at once, plus the parts a worker never needed: a handshake, definitions, where scripts live, and runs that the host starts.

## Transport

UTF-8 JSON, one message per line (`\n`). `JSON.stringify` never writes a raw newline, so a line is a message. Every message is an object with a `type`. A message with a type the receiver does not know is ignored, never an error, so that either side can grow first.

## Handshake

```
front → host   { type: 'hello', protocol: 1, role: 'studio' | 'runner' }
host → front   { type: 'welcome', protocol: 1, host: { name, version }, source, world }
```

- If the protocols differ, the host sends `{ type: 'refused', message }` and closes. **(open)** Whether a lower protocol may be served.
- `source` says where scripts live:
  - `{ kind: 'folder', path }`: the front end opens the folder as it does now. The host reads the files from disk when it runs.
  - `{ kind: 'files', files: [{ name, text }] }`: the host holds the scripts; the front end edits them in memory (see "Scripts held by the host").
- `world` is the host's definitions in the format `src/host-api.js` checks (`{ globals, types }`; `normalize` turns it into what `Project.setWorld` takes). The host may send a new one at any time: `{ type: 'world', world }`. Problems found in it (`normalize` gives them) are shown by the front end.

The Runner has no editor, so it ignores `world` and `files` except to run them.

## Runs

A **run** is one execution of a program. Every message about a run carries `run`, an id the host chooses (a string or a number, unique for the life of the connection).

### Started by the host

When an application event fires, or the host starts a script for any other reason:

```
host → front   { type: 'started', run, cause: 'event' | 'request', call, event?, files? }
```

`call` is the procedure that was called. `files` is given only if the program differs from what the front end already knows (`source`). The front end shows output and debug state under this run.

### Started by the front end (F5 with a host)

```
front → host   { type: 'run', request, call, optional, maxSteps, maxMs, pauseOnError, breakpoints: { script: [line] }, files? }
host → front   { type: 'started', run, cause: 'request', request, call }
```

`files` is sent when the Studio runs text the host does not have (unsaved edits, or Ctrl+F5, which runs one file alone). If the host cannot run at that moment it answers `{ type: 'declined', request, message }`. **(open)** Whether the host may run edited, unsaved text of a program it also has on disk or in a document.

### While a run is going

```
host → front   { type: 'print', run, lines: [text] }
               { type: 'done', run, ms }
               { type: 'failed', run, kind: 'compile' | 'runtime' | 'other', errors: [{ script, line, column, message, number? }], stack }
front → host   { type: 'stop', run }
```

`print`, `done` and `failed` are unchanged from `src/worker.js`. A run ends with exactly one `done` or `failed`. **(open)** `stop`: a worker is ended by terminating it, and a host's process cannot be. The engine would need a way to abort a `Runtime` (the step and time limits already stop one). Until then a host may answer `stop` by ignoring it.

## The debugger

Breakpoints belong to the connection, not to a run: they apply to every run, including ones the host starts later.

```
front → host   { type: 'breakpoints', script, lines }               the breakpoints of one file, from now on
host → front   { type: 'breakpoints', script, asked, used }         where they ended up (a line with no statement moves down)
host → front   { type: 'paused', run, reason, script, line, stack, error }
               { type: 'resumed', run }
front → host   { type: 'debug', run, action: 'resume' | 'stepInto' | 'stepOver' | 'stepOut' | 'pause' }
               { type: 'ask', run, id, what: 'variables' | 'expand' | 'lookup', frame, ref, name }       only while that run is paused
host → front   { type: 'answer', run, id, result }
```

All as in `src/worker.js`, with `run`. Notes:

- **The host keeps running while a run is held.** Only the held run's thread waits (`Debugger` in `engine/vm.js`). The protocol never blocks the host; what the host does in that time (for example a second firing of the same event) is its own business, and the second firing is simply another `started` with another `run`.
- Several runs may be held at once. The front end shows each; `debug` and `ask` name the run.
- `ask` for a run that is not held is answered with `result: null`.
- A held run has no timeout in the protocol. **(open)** Whether the front end can ask the host to let go of every held run (a "release all" for a front end that closes), and what the host does with held runs when the pipe closes. Proposal: when the pipe closes, the host resumes all held runs and drops its breakpoints.

## Scripts held by the host

Only when `source.kind` is `'files'`.

```
front → host   { type: 'save', name, text }                  the user saved a file (Ctrl+S)
host → front   { type: 'saved', name } | { type: 'save-failed', name, message }
host → front   { type: 'files', files: [{ name, text }], removed?: [name] }      the host changed its scripts
front → host   { type: 'create' | 'delete' | 'rename', ... }
```

- Explorer, search and replace in files, and rename work on the front end's copy of the files (every file is in the `Program` already). Their edits are saved with `save`.
- `files` from the host replaces files the user has not changed; for a changed one the front end asks, as it does now for a file changed on disk.
- **(open)** What saving means to the host (a document is changed, the host reloads handlers?), whether `create`, `delete` and `rename` exist at all in this mode, and how the front end shows names that are not paths.

## Not covered yet

- Calls from a script into the host (the host object's functions and events): these run inside the host and need no message; only their definitions travel, in `world`.
- Forms.
- Connection loss: the front end shows "Host disconnected", keeps the text, and goes back to having no host (the world empties). The host treats a closed pipe as in "The debugger".
- Security: the pipe is reachable only by the user that owns it (socket file mode `0600`; the named pipe's default access list). Any process that can connect can run code in the host, so the host must create the pipe in a place other users cannot write to.

## What this changes in the code (later)

- `src/worker.js` keeps its messages and gains a `run` field (a constant when only one run exists), so the Studio's own worker is the first implementation of the protocol, with no pipe.
- `src/main.js` stops talking to `app.worker` directly and talks to a **run source** with two backends: the local worker, and the pipe. This is the same seam as the source of files, and the same `--pipe` decides both.
- The host-side adapter (in the runtime package) implements the host half of this document on top of `Runtime` and its `debug()`.
