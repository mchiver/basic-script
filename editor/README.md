# BasicScript Editor

A desktop editor for BasicScript, built with Electron and CodeMirror 6. It is part of this repository but not of the npm package: `@mchiver/basic-script` stays the runtime that other programs embed.

```
cd editor
npm install
npm start           # builds renderer/dist, then opens the window
npm test            # unit tests, and the editor in a real window (skipped without a display)
```

On Linux, Electron wants `chrome-sandbox` owned by root with mode 4755. `npm start` says how to set it, and meanwhile starts with `--no-sandbox`.

## The Runner

The same application with `--runner` is a console that runs scripts, with no editor and no debugger.

```
npm run runner -- --folder demo      # runs the folder's program (Main); F5 runs it again, Shift+F5 stops
npm run demo -- --runner             # launched by the sample application: its runs and what they print
```

Launched by a host (`--pipe`), it shows every run the application reports and can stop them. Errors give the file, line and message.

## In a web page

The same editor is a library for a web page, in Chrome and Edge: it opens real folders with the File System Access API, which Firefox and Safari lack (they get a message). `npm run web` builds it into `web/dist/` and serves a sample application on localhost: a page with a button, scripts in a folder you choose, and the editor that debugs them.

```html
<div id="workbench" style="height: 600px"></div>
<script src="dist/engine.js"></script>
<script src="dist/forms.js"></script>           <!-- the forms runtime: the editor takes the default palette of controls from it -->
<script src="dist/lang.js"></script>
<script src="dist/basic-editor.js"></script>    <!-- with worker.js and run.js beside it -->
<script>
  BasicScriptEditor.create(document.getElementById('workbench')).then((editor) => editor && editor.restore());
</script>
```

An application with scripts of its own calls `editor.attach({ runtime, folder, ... })` in place of `restore()` (`src/web.js`, and `web/sample.js`). An application with forms makes its `Runtime` through the forms runtime and gives each form a place in its own page (`../docs/forms.md`); the sample does, with the form `Hello`. The page must be served over https or from localhost. In a browser, deleting a file is for good, and the browser asks for leave to use a folder again after the page is loaded again.

## What it does

- **Colours**: keywords, strings, numbers, comments and type names, from the engine's own lexer rather than a grammar that could disagree with it. Light and dark themes, following the system.
- **Completion** (Ctrl+Space, and as you type after `.`, `As`, `New`, `Inherits`, `Implements`, `Exit`, `End`): variables in scope, procedures and classes of every file of the program, the built-in functions, and the members of an object when its type is known. Each entry has its declaration and help beside it.
- **Tips**: hover for what a name is (`Function CircleArea(radius As Double) As Double`, with the comment above it); the call being written shows its parameters with the current one marked (Ctrl+Shift+Space opens it on demand).
- **Mistakes** underlined as you type, from the parser, the compiler and the linker, and listed under **Problems**. The line being typed is judged after a pause.
- **Blocks written whole**: at the start of a line the list also offers `For … Next`, `If … Then`, `Sub …` and the like; Tab goes from one place to fill in to the next.
- **Writing for you**: Enter indents and writes the `End` of a block, capitals of keywords and names are corrected when you leave the line, Shift+Alt+F lays out a file or selection.
- **Going places**: F12 or Ctrl+click for the definition (also in another file), Ctrl+P for a file, Ctrl+Shift+O for a symbol, Ctrl+G for a line, the object and procedure lists above the text, the Outline, F8 for the next problem. Find and replace (Ctrl+F, Ctrl+H), and Find in Files with Replace All.
- **Names**: Shift+F12 lists every use of a name; F2 renames it across the program, taking along what belongs to it (interface members and overrides, `object_Event` handlers, named arguments). It refuses a new name that would change what the program means, and a member that is also written after something of unknown type. Names inside strings (`CallByName`) are not touched. Rename and Replace All change the open tabs, opening files as needed; nothing is written until you save.
- **Forms**: a file with a `Page` or `Control` block shows its form beside the code, drawn with BasicScript's own controls and without its code running. The **Form** side view has the toolbox, the controls as a tree, and the properties and events of what is selected. Drag a type from the toolbox onto the form, or double-click it; drag a control to another place, into another holder or into a cell of a Layout; a control with an exact place (`X`, `Y`) moves by as much as it is dragged, and its edges size it. Of `Tabs`, the tab in front is drawn: a click on a caption, or choosing a control in a tab behind, brings that tab forward, which changes the drawing and not the text. Delete removes, Ctrl+C, X and V copy, cut and paste, F2 renames with every use in the file, the arrows go through the controls, and a double click goes to the control's event procedure, writing it if it is not there. The text is the form: every change is a change of the block's lines and one step of undo, and what is typed in the code is drawn a moment later. With several blocks in a file, the one the cursor is in is designed. The button at the top right of the form folds it away. **New Form…** and **New Control…** (the File menu, or the command palette) ask for a name and write an empty block, at the end of the file on screen or in a new file. F5 runs it: see Running.
- **Folders are programs**: open a folder and its files see each other, as they would when run together.
- **Running** (F5): the whole program in a worker, `Main` called if there is one; Ctrl+F5 runs the current file alone. A program with forms runs in a window of its own that is never shown, and each form `Main` shows has a window: closing it closes the form, `Show vbModal` holds the other forms until it is closed, and the run ends when `Main` has returned and the last form is closed. Ctrl+F5 on a file with a `Page` block shows that form, with the whole program loaded and no `Main` called. In a web page a program with forms runs in a frame of the page that is never shown, and each form has a small window inside the page, in front of the editor: a title bar to drag it by and a button that closes it; a form that cannot be used now, behind a modal one or while the program is held, is dimmed. Also: the Run Procedure command calls any public procedure without parameters. Output and errors appear under **Output**, each error with a link to its line; a run-time error also marks the line and goes to it. Stop ends the worker, so a program that never returns costs nothing. Step and time limits are in Settings.
- **Debugging**: click beside a line number (or F9) for a breakpoint; F5 runs and continues, F10 steps over, F11 into, Shift+F11 out, F6 pauses. While held, the Debug panel has the call stack and the variables (locals, `Me`, module; objects and arrays open), and hovering a name shows its value. An error that nothing handles holds the program where it happened (a setting), and F5 then runs again. Breakpoints changed in a file that was edited after the program started take effect at the next run.
- **Host API**: the editor knows nothing of a host until one is connected (not built yet). Until then a host's objects are undefined, and so is any member of them.
- **Reference**: every built-in function and class with its help (F1 looks up the word at the cursor).
- A command palette (Ctrl+Shift+P), tabs, an explorer, session restore, and settings for layout (the same as WebStarter's).

## The host

A script sees the language and whatever objects its host hands it (`Plan`, `Files`, ...). Started on its own, the editor knows none: under `Option Explicit` a host object is an undefined variable, and Run (F5) gives scripts only what the engine has.

An application connects by launching the editor with `--pipe <name>` (`PROTOCOL.md`; `../adapter.js` is its half). The editor then opens the application's folder, knows its objects, shows the runs it starts, holds them at breakpoints, and F5 runs in the application. An application that has forms draws them itself; the editor designs them, and while it holds a run the application's forms take no clicks. With an application that has no forms, a `Page` block is a mistake and has no designer. It tells the application what it saves, and what other programs change in the folder, so that it can load the scripts again. A breakpoint that may be off because of unsaved edits is grey. `npm run demo` tries it with a small one: press Enter in the terminal to click its button.

Not yet: more than one held run on screen at a time (they are shown one after another).

## How it is put together

| Path | Content |
|---|---|
| `main.js`, `preload.js` | The main process: window, menu, files, settings. The window is sandboxed, with context isolation; `preload.js` is the only way out of it. |
| `renderer/` | The Studio's page: `index.html` and `style.css`. `renderer/dist/` is built, and not kept in git. |
| `src/workbench.css` | The workbench's styles. They live in its shadow root, apart from the page's. Tests reach inside through `app.root`. |
| `src/workbench.js` | The workbench, drawn into an element it is given: tabs, files, commands, panels, running. |
| `options` of `createWorkbench` | `parts` switches parts off (`{ parts: { explorer: false } }`); `keys: false` leaves the commands' keys to a menu. |
| `src/page-link.js` | An application in the same page: `workbench.attach({ runtime, folder, ... })` runs and debugs its live `Runtime`, with the messages of the protocol and no pipe. `../link.js` is the application's half, shared with `../adapter.js`. |
| `src/web.js`, `src/browser-host.js` | The library for a web page, and its file layer on the File System Access API. `web/` is a sample page. |
| `src/runner.js`, `renderer/runner.html` | The Runner's window. |
| `src/studio.js` | The Studio's window around it: native menu, title, closing, the pipe, the last session. |
| `src/editor.js` | One CodeMirror view for many files, with everything above wired in. |
| `src/program.js` | The files of the program in one `BasicScript.Project`, and what linking finds. |
| `src/host-api.js` | Checks the definitions a host sends, and gives the language service the world it takes. |
| `src/host-link.js` | The front end's side of a connected host: its runs, held runs, output. It reaches the host over a bridge: the pipe (held by `main.js`) or `page-link.js`. |
| `src/designer.js` | The form designer: the form drawn beside the code by the forms runtime (`../forms/`), the mouse and the keys on it, and its side view. What it does to the text is `lang/design.js`. |
| `src/views.js`, `src/lists.js`, `src/ui.js`, `src/settings.js` | The side views, the object lists, small pieces of interface, the settings. |
| `src/worker.js` | Where programs run, and the debugger's messages; the debugger itself is the engine's (`runtime.debug`). |
| `src/run-forms.js`, `renderer/run.html`, `run-preload.js` | Where a program with forms runs: a hidden window with the engine, the forms runtime and `worker.js`, which gives each form a window. `main.js` makes it and ends it; `src/window-program.js` makes it look like a worker to the Studio and the Runner. |
| `src/frame-program.js` | The same in a web page: a hidden frame of the page with `run-forms.js`, and the small windows of the forms in front of the workbench. |
| `lang/` | What an editor knows of the language: `outline`, `assist` (completion, tips, definitions, mistakes), `writing` (layout), `help` (the built-ins), `design` (a `Page` or `Control` block as a designer needs it, and the lines that change for what its user does), copied from WebStarter's `lang/basic/`, and `refactor` (references and rename), written here. They need only the engine. |
| `tools/build.js` | Joins the engine from `../engine` (not from npm) with `lang/` and bundles CodeMirror. |

`lang/help.js` describes the built-in functions by hand. A test checks that each is a name the engine has; it cannot check that the text is still true.
