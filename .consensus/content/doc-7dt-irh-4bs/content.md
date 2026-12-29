# Studio notes

What is worth knowing of the Studio (`editor/`) beyond what `editor/README.md` and `editor/PROTOCOL.md` say: the decisions it rests on, how its parts fit together, and what is easy to get wrong. Carried over on 2026-12-29 from `editor/NOTES.md`, which was written up to 2026-12-22 and is no longer in the repository; what had become untrue was corrected then. "The user" in the decisions is the owner.

## Decisions the user made

- The Studio lives in `editor/` of this repository, with its own `package.json`. It is **not** in the npm package (the root `files` list is a whitelist).
- `editor/lang/` began as a copy of WebStarter's `lang/basic/` (`outline`, `assist`, `writing`, `help`, and later `design`); `refactor` was written here. The user wants it to end up in this repository's distribution, not on npm. WebStarter still has its own copy; nothing there was changed. Promoting `lang/` to a shared place is open.
- **Host design** (2026-12-22). The **Library**: the engine, the debugger and the editor's UI, embeddable; a host application instantiates it and provides the host object (its state, callable functions, events the script implements). The **Studio**: a standalone Electron application around the same UI. The **Runner**: a console with debug messages and no editor.
- **The Runner is the Studio with a command line switch** (`--runner`), not an application of its own (2026-12-22, in place of a separate Runner). It can run a folder without a host, and has no debugger.
- There is **no Connect To Host command**: the host always launches the Runner or the Studio with the pipe already attached (2026-12-22). Started on its own, either has no host.
- **Scripts are files in a folder, only** (2026-12-22, in place of an earlier decision that a host could also hold them and send them over the pipe). A connected host names the folder.
- **The pipe is named on the command line** (`--pipe <name>`; 2026-12-22): a Unix socket on Linux and macOS, a named pipe on Windows, no open port. Without it the front end has no host.
- **Breakpoints hit in scripts the host starts itself** on an application event, not only on F5 (2026-12-22). The debugger attaches to the host's `Runtime`, over the pipe when connected, and the front end shows the paused state.
- **While a host-started script is held, the host keeps running, and decides** what that means for itself (for example a second firing of the same event). The protocol only reports the held state and takes continue and step; it does not block the host (2026-12-22). The engine holds only the thread, not the process.
- **Stop ends one run**, not everything in the `Runtime` (2026-12-22). In the engine: the `signal` option of `call()` and `run()`.
- **When the pipe closes, held runs are stopped** (not resumed), and breakpoints are dropped (2026-12-22).
- **F5 with a host runs the unsaved text, for that run only**; the host's saved scripts and events are unaffected (2026-12-22).
- **The host decides when a saved file takes effect**; the Studio tells it what changed (`changed`), and it may reload (2026-12-22).
- **Protocol versions must match exactly** for now (2026-12-22).
- **There is no debug flag**: every run the application starts can be held (2026-12-22). Only one held run is on screen at a time (the user: leave it).
- **`Stop`** holds under a debugger; where nobody can debug (no debugger, the Runner, the debug panel off) it does nothing (2026-12-22). `host.ended` tells a host that a script ran `End`.
- **The Library** (2026-12-22): it runs in any web page, Electron included; an application gets the whole workbench, with parts it can switch off; it works with **real folders only** (the application does not supply file functions of its own). Chrome, Edge and Electron only is fine: Firefox and Safari lack the folder picker, and get a message.
- An unconnected Runner or Studio **ignores any `host.json`** (it is not read at all) and knows no host: the world is empty, so the host is undefined, and a reference to a host member is a mistake. Host definitions come only from a connection, in the format `editor/src/host-api.js` checks.
- Perhaps one day, not now: a "Debug" button on an application's error popup. A run that has ended cannot be looked into, so the failed run would have to be held while the popup is up and the Studio starts.
- Debugger, later and only if the user wants them: watch expressions (the hard one: compiling inside a held frame), changing values, conditional breakpoints.

## Testing (the user's wish, 2026-12-22)

While working, run only the tests aimed at the change (`node --test test/runner.test.js`, or `--test-name-pattern`). Run the whole suites once, as the last step. Do not repeat runs to chase a test that fails now and then unless the user asks: report it and go on.

## How it fits together

The table in `editor/README.md` says which file is what. The parts that are easy to get wrong:

- **One CodeMirror view, many states.** Each tab holds an `EditorState`; `activate()` swaps it with `view.setState`. Plugins are recreated on a swap, so per-view timers and "typed recently" bookkeeping live in the `Watch` plugin in `src/editor.js`.
- **The program is the Project.** `src/program.js` wraps `BasicScript.Project` (`lang/assist.js`). Every BASIC file of the open folder is in it, open or not, plus untitled tabs. A file that is not BASIC (a `.json` file, say) must **never** be put in it (`makeDoc`, `onUpdate` and `closeDoc` check `doc.basic`).
- **`kit.knowing(state)` puts a file in the program if it is missing.** So a view that still holds a closed file brings it back. `activate(null)` replaces the state with a blank, non-BASIC one for that reason.
- **Linking** (`Program.check()`) makes a `Runtime`, `load`s each file that compiles, and calls `runtime.link()`, which finds link errors without running code. Results are kept per file for as long as its text is the same. Anything that changes which files are in the program must call `scheduleCheck()`.
- **The host world**: `Program.setWorld(world)` takes `{ designers, types, globals }` (shape in the header of `lang/assist.js`), adds the default palette of controls to it, and registers a placeholder `{}` for each global when linking. A connection calls it (`src/host-link.js`) with the output of `normalize()` in `src/host-api.js`, and empties it when the host is gone.
- **Running** a program without forms is in `src/worker.js` (the engine is joined in front of it by `tools/build.js`); Stop terminates the worker. A program with forms runs in a hidden window on the desktop and in a hidden frame in a web page (`src/run-forms.js`, `src/window-program.js`, `src/frame-program.js`). `Main` is called if it exists. The whole program is every file the Project knows.
- **References and rename** are `lang/refactor.js`, on top of `Project.meaning`. Related declarations are renamed together (`family` and `targetsOf`). `app.applyEdits` changes several files at once, opening tabs; it never writes to disk.
- **The view holds the live state** of the active tab; `doc.state` is stale until `activate()` saves it. Setting it without saving lost edits once (see the test "activating the file that is on screen already").
- A run-time error is kept in `Program.failure` with the text that ran, so it goes away when the text changes.
- **The debugger** is the `Debugger` class at the end of `engine/vm.js` (kept there so the list of engine files, which browser hosts load by script tag, did not change). While it watches, every `STMT` takes the slow path; otherwise there is no cost. A held thread is simply not pumped. The editor talks to it through `src/worker.js`, and through the link when a host is connected.
- **What the application starts itself** is seen through `runtime.observer` (engine), which tells `link.js` of `run`, `call`, `create`, `adopt`, `invoke`, and of `get`, `set` and `setObject` where they run a procedure (a plain field runs none). Module code that runs before a Runtime is attached (a reload's) is not seen.
- `tools/build.js` reads the engine from `../engine`, not from npm, and writes `renderer/dist/` and `web/dist/` (ignored by git). `npm start` and the tests build first.
- Menu accelerators for keys CodeMirror also handles (Ctrl+F, Ctrl+H, F12, Shift+Alt+F, Ctrl+/ and the zoom keys) use `registerAccelerator: false`, so the menu shows them and CodeMirror acts on them. Electron accelerators cannot be chords.

## Gotchas

- The engine takes named arguments only in calls within the same file.
- **Tests must not leave changed files open.** Closing the window asks "Save the changes?" with a native dialog, which nothing can answer, and the run hangs. `test/app.test.js` marks the documents saved in `test.after`. Keep doing that, and do not kill the run with `pkill`.
- **Playwright waits and clicks hung** on the Linux machine this was first built on, when the desktop gave the window no frames (seen under Wayland). The tests therefore use `until()` (timers) and `page.evaluate` instead of `click`, `waitForSelector` and `screenshot`, and pass `--disable-gpu`.
- The window tests start Electron with `--no-sandbox` and a throwaway `--user-data-dir`, in a throwaway folder under the system temp directory. They run one file at a time (`--test-concurrency=1`): each rebuilds `renderer/dist/`, and they failed now and then side by side.
- `window.app` is exposed in the renderer. The tests use it (`app.openPath`, `app.applyEdits`, `app.command`, `app.problems`, `app.program`, `app.view`, `app.isDirty`, `app.closeDoc`).
- `lang/help.js` is hand-written text. `test/program.test.js` checks that every function in it exists in the engine, nothing more.
- Untitled tabs count as part of the program while open, so a scratch file with its own `Main` conflicts with a folder's `Main` when you run. Possibly wrong; to be decided with the user.
- **Not tried by any test**: the real folder pickers of a browser, a folder on disk there, and the browser's question on leaving; the tests use the browser's private file system.
