# Editor: working notes

For whoever continues this (a later session, or a person). README.md says what the editor does; this says where it stands, why it is the way it is, and what comes next. Last updated 2026-12-22.

## State

- The first version is committed (`7a8fd6e`). The work of 2026-12-22 (rename, references, run-time error marks, snippets, replace in files, JSON colours, close-prompt test, the fix below) is committed on `main`, the fix in a commit of its own.
- `cd editor && npm install && npm start`. `npm test` runs 45 tests: unit tests, and tests that drive the real window. The root suite runs 1,925.
- The **debugger** (breakpoints, stepping, variables, hover values, pause on error) is done and committed on `main`. It changed the engine (`engine/vm.js`, `engine/compiler.js`), which other applications embed. The user has used it; screenshots time out on this machine, so it cannot be checked visually from a session.
- Done: colours, completion, hover and parameter tips, mistakes (parser, compiler, linker) in the text and under Problems, auto-indent and auto-`End`, capitals, format, tabs, explorer, outline, search in files, reference panel, command palette, settings, run in a worker, session restore, the **host API file** (`host.json`, editing help only), find all references, rename, run-time error marks, block snippets, replace in files, JSON colours.

## Decisions the user made

- The app lives in `editor/` of this repository, with its own `package.json`. It is **not** in the npm package (the root `files` list is a whitelist). The npm package stays the runtime only.
- `lang/` (outline, assist, writing, help) is a **copy** of WebStarter's `lang/basic/` (`../webstarter.git`), without `design.js`. The user wants it to end up in this repository's distribution, not on npm. WebStarter still has its own copy; nothing there was changed. Promoting `lang/` to a shared place is open.
- The user's machine has Electron's `chrome-sandbox` set up (owner root, mode 4755), so `npm start` runs sandboxed there.

## How it fits together

See the table in README.md. The parts that are easy to get wrong:

- **One CodeMirror view, many states.** Each tab holds an `EditorState`; `activate()` swaps it with `view.setState`. Plugins are recreated on a swap, so per-view timers and "typed recently" bookkeeping live in the `Watch` plugin in `src/editor.js`.
- **The program is the Project.** `src/program.js` wraps `BasicScript.Project` (`lang/assist.js`). Every BASIC file of the open folder is in it, open or not, plus untitled tabs. A file that is not BASIC (`host.json`) must **never** be put in it (`makeDoc`, `onUpdate` and `closeDoc` check `doc.basic`).
- **`kit.knowing(state)` puts a file in the program if it is missing.** So a view that still holds a closed file brings it back. `activate(null)` replaces the state with a blank, non-BASIC one for that reason.
- **Linking** (`Program.check()`) makes a `Runtime`, `load`s each file that compiles, and calls `runtime.link()`, which finds link errors without running code. Results are kept per file for as long as its text is the same. Anything that changes which files are in the program must call `scheduleCheck()`.
- **The host API** (`src/host-api.js`): `normalize(text)` never throws and gives `{ world, problems }`. The world is what `Project.setWorld` takes (`designers`, `types`, `globals`; shape documented in the header of `lang/assist.js`). Methods keep their return type in `type`; the file also accepts `returns`. `Program.setWorld` also registers a placeholder `{}` for each global when linking, so `Option Explicit` does not call them undefined. Problems in `host.json` are stored in `app.hostProblems` and merged in `check()`; `onMarks` skips that file.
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
- `host.json` is read only from the root of the open folder.

## Next, in order

1. **What Run gives a script of the host** (`Plan` and the like). **The user wants to think about this first; do not build it yet.** Generated stubs from `host.json` were rejected: the engine is plugged into many applications and the host changes all the time. Proposed instead, not yet accepted: an optional, user-written `host.js` in the folder that returns `{ globals }`, evaluated afresh in the worker on each Run, with a trust question before it first runs or after it changes. The alternative is connecting to a running host.
2. JSON mistakes underlined in `host.json` itself (they are only under Problems).
3. Debugger, later and only if the user wants them: watch expressions (the hard one: compiling inside a held frame), changing values, conditional breakpoints.
4. Bigger: packaging with electron-builder and a file association, promoting `lang/` to a shared place.
5. Polish: a changed-file mark in the explorer, reordering tabs, key bindings the user can change.

## Files outside `editor/` that changed

- `.gitignore`: `editor/renderer/dist/`.
- `README.md`: one row for `editor/` in the folders table.
