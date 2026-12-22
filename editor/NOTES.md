# Editor: working notes

For whoever continues this (a later session, or a person). README.md says what the editor does; this says where it stands, why it is the way it is, and what comes next. Last updated 2026-12-22.

## State

Where the last session stopped (2026-12-22). Everything below is committed on `main` and pushed to `origin`.

- **The five steps of the Library are done** (see "Next, in order"). So are the Runner (`--runner`, `src/runner.js`) and the gaps in working with a host.
- **Next:** nothing is chosen. What was offered: JSON mistakes, packaging, moving `lang/` to a shared place, polish. The version on npm does not have `link.js`, `Stop`, `host.ended` or `runtime.observer` unless a new one is published.
- **Open question:** untitled tabs count as part of the program, so a scratch file with its own `Main` clashes with the folder's (see Gotchas).
- `cd editor && npm install && npm start`. `npm test` runs 74 tests (the browser ones want Google Chrome, and are skipped without it), one file at a time (the window tests each rebuild `renderer/dist/`, and failed now and then side by side). `npm run demo` opens the Studio connected to a sample application. The root suite runs 1,959.
- **Two root tests are timing-sensitive** and fail now and then on a busy machine: "the limits of the Runtime hold for every call that brings none of its own" (`tests/limits.test.js`, a 40 ms limit) and "long work inside methods is sliced, and abort stops it" (`tests/objects-vm.test.js`). Both failed before the work of this day touched what they test, or without it. The limits one failed in both of the last two full runs, after `call()` changed, and passed with its file run alone before the second change; the change adds a function call per `call()`, none per statement (not measured). `npm run test:browser` was not run: `playwright` is not installed at the root.
- "Ctrl+Space offers what can come next, with help beside it" (`test/app.test.js`) failed once and **the cause is not known**: it did not recur in 12 runs of the file or 80 repeats of its steps. In those, the list once took 1.9 s (usually under 0.1 s; the test allows 6 s). The next test, on underlining a mistake, did fail once in 12 runs: it slept 2.2 s for something that takes 1.5 s and once took 2.7 s. It waits for the result now. What stalls is not known.
- The user has tried the host connection, the reload on save and steps 1 and 2 of the Library; steps 3 and 4, `Stop`, the Runner and the closing of the host gaps have only the tests; step 5 (`npm run web`) the user has tried by hand and found working.
- The **debugger** (breakpoints, stepping, variables, hover values, pause on error) changed the engine (`engine/vm.js`, `engine/compiler.js`), which other applications embed. Screenshots of the Electron window time out on this machine; the web sample can be photographed with headless Chrome.
- The editor has: colours, completion, hover and parameter tips, mistakes in the text and under Problems, auto-indent and auto-`End`, capitals, format, tabs, explorer, outline, search and replace in files, reference panel, command palette, settings, session restore, references, rename, run-time error marks, block snippets, JSON colours, and the connection to a host.

- **`Stop` and `End`** (2026-12-22, asked for by the user): `Stop` holds under a debugger; where nobody can debug (no debugger, the Runner, the debug panel off) it does nothing (the user's decision); `host.ended` tells a host that a script ran `End`. 
- **Window tests still fail now and then.** After the `Stop` work, "a new file takes typing, lays out blocks and closes them" failed once in the full suite, and a test of `test/app.test.js` not identified (`true` where `false` was wanted) once in 8 runs of the file. 20 more runs of the file then passed. Causes not known; neither is known to be new or old.

## Testing (the user's wish, 2026-12-22)

While working, run only the tests aimed at the change (`node --test test/runner.test.js`, or `--test-name-pattern`). Run the whole suites once, as the last step. Do not repeat runs to chase a test that fails now and then unless the user asks: report it, note it here and go on.

## Decisions the user made

- The app lives in `editor/` of this repository, with its own `package.json`. It is **not** in the npm package (the root `files` list is a whitelist). The npm package stays the runtime only.
- `lang/` (outline, assist, writing, help) is a **copy** of WebStarter's `lang/basic/` (`../webstarter.git`), without `design.js`. The user wants it to end up in this repository's distribution, not on npm. WebStarter still has its own copy; nothing there was changed. Promoting `lang/` to a shared place is open.
- The user's machine has Electron's `chrome-sandbox` set up (owner root, mode 4755), so `npm start` runs sandboxed there.

- **Host design** (2026-12-22). Three products: the **Library** (engine, debugger, and the editor UI, embeddable; a host application instantiates it and provides the host object: its state, callable functions, events the script implements, an anchor for future Forms); the **Runner** (a pristine Electron app embedding the engine: console, debug messages, a Forms anchor); the **Studio** (a standalone Electron app embedding the editor UI: editor, debugger, packager; what `editor/` is now). There is **no Connect To Host command**: the host always launches the Runner or the Studio with the pipe already attached (the user's decision, 2026-12-22); started on its own, either has no host. The pipe goes to a small adapter in a host process that owns the live host object and runs the scripts. The messages of `src/worker.js` are the starting protocol. The Studio's own worker run (F5) is the case with no host.
- **Scripts are files in a folder, only** (the user's decision, 2026-12-22, in place of an earlier one that a host could also hold them and send them over the pipe). A connected host names the folder.
- **The pipe is named on the command line** (`--pipe <name>`; the user's decision, 2026-12-22): a Unix socket on Linux and macOS, a named pipe on Windows, no open port. Without it the front end has no host.
- **Breakpoints hit in scripts the host starts itself** on an application event, not only on F5 (the user's decision, 2026-12-22). The debugger attaches to the host's `Runtime`, over the pipe when connected, and the front end shows the paused state.
- **While a host-started script is held, the host keeps running, and decides** what that means for itself (for example a second firing of the same event). The protocol only reports the held state and takes continue/step; it does not block the host (the user's decision, 2026-12-22). The engine already holds only the thread, not the process (`Debugger` in `engine/vm.js`).
- **Stop ends one run**, not everything in the `Runtime` (the user's decision, 2026-12-22). In the engine: the `signal` option of `call()` and `run()`.
- **When the pipe closes, held runs are stopped** (not resumed), and breakpoints are dropped (the user's decision, 2026-12-22).
- **F5 with a host runs the unsaved text, for that run only**; the host's saved scripts and events are unaffected (the user's decision, 2026-12-22).
- **The host decides when a saved file takes effect**; the Studio tells it what changed (`changed`), and it may reload (the user's decisions, 2026-12-22).
- **Protocol versions must match exactly** for now (the user's decision, 2026-12-22).
- **The Runner is the Studio with a command line switch**, not an app of its own (the user's decision, 2026-12-22, in place of the three products' separate Runner).
- **Finalizing the Library is important** (the user, 2026-12-22): it is the next large piece.
- **The Library** (the user's decisions, 2026-12-22): it runs in any web page, Electron included; an application gets the whole workbench, with parts it can switch off; it works with **real folders only** (the application does not supply file functions of its own). Chrome, Edge and Electron only is fine: Firefox and Safari lack the folder picker, and get a message.
- Perhaps one day, not now: a "Debug" button on an application's error popup. A run that has ended cannot be looked into, so the failed run would have to be held while the popup is up and the Studio starts.
- An unconnected Runner or Studio **ignores any `host.json`** (it is not read at all) and knows no host: the world is empty (`{}`), so the host is undefined; a reference to a host member is a mistake. Host definitions come only from a connection, in the format `src/host-api.js` checks.

## How it fits together

See the table in README.md. The parts that are easy to get wrong:

- **One CodeMirror view, many states.** Each tab holds an `EditorState`; `activate()` swaps it with `view.setState`. Plugins are recreated on a swap, so per-view timers and "typed recently" bookkeeping live in the `Watch` plugin in `src/editor.js`.
- **The program is the Project.** `src/program.js` wraps `BasicScript.Project` (`lang/assist.js`). Every BASIC file of the open folder is in it, open or not, plus untitled tabs. A file that is not BASIC (a `.json` file, say) must **never** be put in it (`makeDoc`, `onUpdate` and `closeDoc` check `doc.basic`).
- **`kit.knowing(state)` puts a file in the program if it is missing.** So a view that still holds a closed file brings it back. `activate(null)` replaces the state with a blank, non-BASIC one for that reason.
- **Linking** (`Program.check()`) makes a `Runtime`, `load`s each file that compiles, and calls `runtime.link()`, which finds link errors without running code. Results are kept per file for as long as its text is the same. Anything that changes which files are in the program must call `scheduleCheck()`.
- **The host world**: `Program.setWorld(world)` takes `{ designers, types, globals }` (shape in the header of `lang/assist.js`) and also registers a placeholder `{}` for each global when linking. Nothing calls it now; a connection will, with the output of `normalize()` in `src/host-api.js`.
- **Running** is in `src/worker.js` (the engine is joined in front of it by `tools/build.js`). Stop terminates the worker. `Main` is called if it exists. The whole program is every file the Project knows.
- **References and rename** are `lang/refactor.js`, on top of `Project.meaning`. Related declarations are renamed together (`family` and `targetsOf`). `app.applyEdits` changes several files at once, opening tabs; it never writes to disk.
- **The view holds the live state** of the active tab; `doc.state` is stale until `activate()` saves it. Setting it without saving lost edits once (see the test "activating the file that is on screen already").
- A run-time error is kept in `Program.failure` with the text that ran, so it goes away when the text changes.
- **The debugger** is the `Debugger` class at the end of `engine/vm.js` (kept there so the list of engine files, which browser hosts load by script tag, did not change). While it watches, every `STMT` takes the slow path; otherwise there is no cost. A held thread is simply not pumped. The editor talks to it through `src/worker.js`.
- `tools/build.js` reads the engine from `../engine`, not from npm, and writes `renderer/dist/` (ignored by git). `npm start` and the tests build first.
- Menu accelerators for keys CodeMirror also handles (Ctrl+F, F12, Shift+Alt+F, Ctrl+/) use `registerAccelerator: false`, so the menu shows them and CodeMirror acts on them. Electron accelerators cannot be chords.

## Gotchas

- The engine takes named arguments only in calls within the same file.
- **Tests must not leave changed files open.** Closing the window asks "Save the changes?" with a native dialog, which nothing can answer, and the run hangs. `test/app.test.js` marks the documents saved in `test.after`. Keep doing that, and do not kill the run with `pkill`.
- **Playwright waits and clicks hang on this machine** when the desktop gives the window no frames (seen under Wayland). The tests use `until()` (timers) and `page.evaluate` instead of `click`, `waitForSelector` and `screenshot`, and pass `--disable-gpu`. A screenshot may still time out.
- The window tests start Electron with `--no-sandbox` and a throwaway `--user-data-dir`, in a throwaway folder under the system temp directory.
- `window.app` is exposed in the renderer. The tests use it (`app.openPath`, `app.applyEdits`, `app.command`, `app.problems`, `app.program`, `app.view`, `app.isDirty`, `app.closeDoc`).
- `lang/help.js` is hand-written text. `test/program.test.js` checks that every function in it exists in the engine, nothing more.
- Untitled tabs count as part of the program while open, so a scratch file with its own `Main` conflicts with a folder's `Main` when you run. Possibly wrong; decide with the user.

## Next, in order

**The Library comes first** (see Decisions). Steps, each leaving the Studio working as before:

1. **Done** (`src/workbench.js`, `src/studio.js`). Split `src/main.js`: a workbench that draws into an element it is given and reaches files and dialogs through one internal layer, and a Studio shell around it (startup, native menu, pipe).
2. **Done** (a shadow root on the element; `src/workbench.css`; `ui.js` draws into the workbench). Keep the styles inside that element, so that an embedding page is not touched.
3. **Done** (`options.parts`, `PARTS` in `src/workbench.js`; `options.keys`; `test/embed.test.js` puts a second workbench on the Studio's page). Switches for the parts (explorer, outline, output, debugger, ...).
4. **Done** (`workbench.attach`, `src/page-link.js`, `test/attach.test.js`). Run and debug against a live `Runtime` in the same page. The host's half of the protocol moved from `../adapter.js` to `../link.js` (in the npm package), which needs only the engine; both transports use it. The application's `Runtime` must come from the same engine as the workbench's (`globalThis.BasicScript`). What is missing with a pipe (below) is missing here too.
5. **Done** (`src/browser-host.js`, `src/web.js`, `web/`, `test/web.test.js`; `npm run web`). The file layer for a plain browser, the message elsewhere, and a sample web page. **Not tried by any test**: the real pickers, a folder on disk, and the browser's question for leave; the tests use the browser's private file system. `showSaveFilePicker` and `showOpenFilePicker` are not tried at all.

**Done** after that: the Runner, a command line switch of the Studio (`--runner`, `--folder`; `src/runner.js`, `test/runner.test.js`). The user agreed (2026-12-22) that it can run a folder without a host and has no debugger. Forms have an empty element waiting in `renderer/runner.html`.

1. **Working with a host application** (`PROTOCOL.md`, `../adapter.js`, `../link.js`, `src/host-link.js`). The gaps were closed or decided on 2026-12-22. `runtime.observer` (engine) tells `link.js` of `run`, `call`, `create`, `adopt`, `invoke`, and of `get`, `set` and `setObject` where they run a procedure (a plain field runs none); there is **no debug flag**, every one can be held (the user's decision). Breakpoints that may be off for the host's own runs are grey. The Studio watches the folder while connected (a browser looks on focus) and tells the host what other programs changed. Module code that runs before a Runtime is attached (a reload's) is not seen. Only one held run is on screen at a time (the user: leave it). Stop ends the held run shown, or all runs when none is held.
2. JSON mistakes underlined in `.json` files (JSON is only coloured).
3. Debugger, later and only if the user wants them: watch expressions (the hard one: compiling inside a held frame), changing values, conditional breakpoints.
4. Bigger: packaging with electron-builder and a file association, promoting `lang/` to a shared place.
5. Polish: a changed-file mark in the explorer, reordering tabs, key bindings the user can change.

## Files outside `editor/` that changed

- `.gitignore`: `editor/renderer/dist/`, `editor/web/dist/`.
- `link.js` (new, in the npm package), `adapter.js` and `package.json`: the split of step 4.
- `README.md`: one row for `editor/` in the folders table.
