# BasicScript Editor

A desktop editor for BasicScript, built with Electron and CodeMirror 6. It is part of this repository but not of the npm package: `@mchiver/basic-script` stays the runtime that other programs embed.

```
cd editor
npm install
npm start           # builds renderer/dist, then opens the window
npm test            # unit tests, and the editor in a real window (skipped without a display)
```

On Linux, Electron wants `chrome-sandbox` owned by root with mode 4755. `npm start` says how to set it, and meanwhile starts with `--no-sandbox`.

## What it does

- **Colours**: keywords, strings, numbers, comments and type names, from the engine's own lexer rather than a grammar that could disagree with it. Light and dark themes, following the system.
- **Completion** (Ctrl+Space, and as you type after `.`, `As`, `New`, `Inherits`, `Implements`, `Exit`, `End`): variables in scope, procedures and classes of every file of the program, the built-in functions, and the members of an object when its type is known. Each entry has its declaration and help beside it.
- **Tips**: hover for what a name is (`Function CircleArea(radius As Double) As Double`, with the comment above it); the call being written shows its parameters with the current one marked (Ctrl+Shift+Space opens it on demand).
- **Mistakes** underlined as you type, from the parser, the compiler and the linker, and listed under **Problems**. The line being typed is judged after a pause.
- **Blocks written whole**: at the start of a line the list also offers `For … Next`, `If … Then`, `Sub …` and the like; Tab goes from one place to fill in to the next.
- **Writing for you**: Enter indents and writes the `End` of a block, capitals of keywords and names are corrected when you leave the line, Shift+Alt+F lays out a file or selection.
- **Going places**: F12 or Ctrl+click for the definition (also in another file), Ctrl+P for a file, Ctrl+Shift+O for a symbol, Ctrl+G for a line, the object and procedure lists above the text, the Outline, F8 for the next problem. Find and replace (Ctrl+F, Ctrl+H), and Find in Files with Replace All.
- **Names**: Shift+F12 lists every use of a name; F2 renames it across the program, taking along what belongs to it (interface members and overrides, `object_Event` handlers, named arguments). It refuses a new name that would change what the program means, and a member that is also written after something of unknown type. Names inside strings (`CallByName`) are not touched. Rename and Replace All change the open tabs, opening files as needed; nothing is written until you save.
- **Folders are programs**: open a folder and its files see each other, as they would when run together.
- **Running** (F5): the whole program in a worker, `Main` called if there is one; Ctrl+F5 runs the current file alone; the Run Procedure command calls any public procedure without parameters. Output and errors appear under **Output**, each error with a link to its line; a run-time error also marks the line and goes to it. Stop ends the worker, so a program that never returns costs nothing. Step and time limits are in Settings.
- **Debugging**: click beside a line number (or F9) for a breakpoint; F5 runs and continues, F10 steps over, F11 into, Shift+F11 out, F6 pauses. While held, the Debug panel has the call stack and the variables (locals, `Me`, module; objects and arrays open), and hovering a name shows its value. An error that nothing handles holds the program where it happened (a setting), and F5 then runs again. Breakpoints changed in a file that was edited after the program started take effect at the next run.
- **Host API**: a `host.json` in the root of the open folder describes the objects the host hands to scripts, and the editor completes, explains and checks them (see below).
- **Reference**: every built-in function and class with its help (F1 looks up the word at the cursor).
- A command palette (Ctrl+Shift+P), tabs, an explorer, session restore, and settings for layout (the same as WebStarter's).

## The host API file

A script sees the language and whatever objects its host hands it (`Plan`, `Files`, ...). The editor cannot know those, so without help `Plan.` offers nothing and, under `Option Explicit`, `Plan` is an undefined variable. `host.json` in the root of the open folder tells it. The command *Host API: Create host.json for This Folder* writes a small example.

```json
{
  "globals": [ { "name": "Plan", "type": "PlanInfo", "description": "The plan being edited." } ],
  "types": [
    {
      "name": "PlanInfo", "description": "A plan.",
      "members": [
        { "name": "Title", "kind": "property", "type": "String", "readOnly": true, "description": "The title." },
        { "name": "Rename", "kind": "method", "params": ["title As String", "Optional force As Boolean"], "returns": "Boolean", "description": "Gives another title." },
        { "name": "Changed", "kind": "event", "params": ["what As String"] }
      ]
    }
  ]
}
```

- Only `name` is required. A member is a `property` unless it says `method` or `event`; a type is a `class` unless it says `interface`. `params` are text as BASIC writes them, or `{ name, type, optional }`.
- `"open": true` on a type says that objects of it may have members the file does not list, so none is reported unknown.
- With the file: `Plan.` completes with the members and their help, hover and parameter hints show their declarations, `Plan.Titel` is underlined as *PlanInfo has no member "Titel"*, and linking no longer calls `Plan` undefined.
- The file is read when the folder is opened and again as you edit it. A mistake in it (bad JSON, a type that is not listed, a name twice) is shown under Problems, against `host.json`.
- It describes; it does not provide. Run (F5) still gives scripts only what the engine has, so a program that uses `Plan` stops there with an error. Stub objects for Run are not built yet.

## How it is put together

| Path | Content |
|---|---|
| `main.js`, `preload.js` | The main process: window, menu, files, settings. The window is sandboxed, with context isolation; `preload.js` is the only way out of it. |
| `renderer/` | `index.html` and `style.css`. `renderer/dist/` is built, and not kept in git. |
| `src/main.js` | The window: tabs, files, commands, panels, running. |
| `src/editor.js` | One CodeMirror view for many files, with everything above wired in. |
| `src/program.js` | The files of the program in one `BasicScript.Project`, and what linking finds. |
| `src/host-api.js` | Reads and checks `host.json`, and gives the language service the world it takes. |
| `src/views.js`, `src/lists.js`, `src/ui.js`, `src/settings.js` | The side views, the object lists, small pieces of interface, the settings. |
| `src/worker.js` | Where programs run, and the debugger's messages; the debugger itself is the engine's (`runtime.debug`). |
| `lang/` | What an editor knows of the language: `outline`, `assist` (completion, tips, definitions, mistakes), `writing` (layout), `help` (the built-ins), copied from WebStarter's `lang/basic/`, and `refactor` (references and rename), written here. They need only the engine. |
| `tools/build.js` | Joins the engine from `../engine` (not from npm) with `lang/` and bundles CodeMirror. |

`lang/help.js` describes the built-in functions by hand. A test checks that each is a name the engine has; it cannot check that the text is still true.
