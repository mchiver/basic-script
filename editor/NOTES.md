# Editor: working notes

For whoever continues this (a later session, or a person). README.md says what the editor does; this says where it stands, why it is the way it is, and what comes next. Last updated 2026-12-21.

## State

- The editor works and is tested, but **nothing is committed**. `editor/`, a line in `.gitignore` (`editor/renderer/dist/`) and a row in the root `README.md` are new and untracked or modified.
- `cd editor && npm install && npm start`. `npm test` runs 16 unit tests and 10 tests that drive the real window. The root suite (`npm test` in the repository root, 1,914 tests) is untouched and passes.
- Done: colours, completion, hover and parameter tips, mistakes (parser, compiler, linker) in the text and under Problems, auto-indent and auto-`End`, capitals, format, tabs, explorer, outline, search in files, reference panel, command palette, settings, run in a worker, session restore, and the **host API file** (`host.json`, editing help only).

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
- `tools/build.js` reads the engine from `../engine`, not from npm, and writes `renderer/dist/` (ignored by git). `npm start` and the tests build first.
- Menu accelerators for keys CodeMirror also handles (Ctrl+F, F12, Shift+Alt+F, Ctrl+/) use `registerAccelerator: false`, so the menu shows them and CodeMirror acts on them. Electron accelerators cannot be chords.

## Gotchas

- **Tests must not leave changed files open.** Closing the window asks "Save the changes?" with a native dialog, which nothing can answer, and the run hangs. `test/app.test.js` marks the documents saved in `test.after`. Keep doing that, and do not kill the run with `pkill`.
- **Playwright waits and clicks hang on this machine** when the desktop gives the window no frames (seen under Wayland). The tests use `until()` (timers) and `page.evaluate` instead of `click`, `waitForSelector` and `screenshot`, and pass `--disable-gpu`. A screenshot may still time out.
- The window tests start Electron with `--no-sandbox` and a throwaway `--user-data-dir`, in a throwaway folder under the system temp directory.
- `window.app` is exposed in the renderer. The tests use it (`app.openPath`, `app.command`, `app.problems`, `app.program`, `app.view`, `app.isDirty`, `app.closeDoc`).
- `lang/help.js` is hand-written text. `test/program.test.js` checks that every function in it exists in the engine, nothing more.
- Untitled tabs count as part of the program while open, so a scratch file with its own `Main` conflicts with a folder's `Main` when you run. Possibly wrong; decide with the user.
- `host.json` is read only from the root of the open folder.

## Next, in order

1. **Stub host objects for Run.** Run gives scripts only what the engine has, so a program that uses `Plan` stops with an error. Build stand-ins from `host.json` (properties with defaults by type, methods that log their calls to Output, returning a default of their `returns` type) and pass them as `globals` to the worker's `Runtime`, ideally through `BasicScript.data()` or plain objects as the README's host section advises. Later, an optional user-written `host.js` to replace the stubs. This finishes the host-API feature.
2. **Rename symbol (F2)** across the folder. The outline knows each declaration; find uses by tokens, and refuse where the name is ambiguous (members of unknown types).
3. **Run-time errors in the editor**: a marker and message on the failing line, the stack clickable. The worker already sends `script`, `line`, `column` and `stack`.
4. Find references (Shift+F12); snippets in the completion list; replace in files; JSON support for `host.json` (`@codemirror/lang-json`); a test of the close prompt with a faked dialog in the main process.
5. Bigger: a debugger (needs engine hooks; read `engine/vm.js` before promising anything), packaging with electron-builder and a file association, promoting `lang/` to a shared place.
6. Polish: a changed-file mark in the explorer, reordering tabs, key bindings the user can change.

## Files outside `editor/` that changed

- `.gitignore`: `editor/renderer/dist/`.
- `README.md`: one row for `editor/` in the folders table.
