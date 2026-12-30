# The Studio in your page

The Studio is also a library for a web page. An application that runs in a browser can have the editor and debugger of its scripts in its own page, working on the scripts while the application runs them.

It needs Chrome or Edge: the Studio opens real folders with the File System Access API, which Firefox and Safari lack. The page must be served from localhost or over https.

## What the page loads

The library is built in the [repository](https://github.com/mchiver/basic-script), in the folder `editor`, with `npm install` and `npm run build`. The files are then in `editor/web/dist`. It is not in the npm package.

```html
<link rel="stylesheet" href="dist/forms.css">
<div id="workbench" style="height: 600px"></div>

<script src="dist/engine.js"></script>
<script src="dist/forms.js"></script>
<script src="dist/lang.js"></script>
<script src="dist/basic-editor.js"></script>
```

- `engine.js` is the engine, in one file. The page uses this one and does not load the nine files as well.
- `forms.js` is the forms runtime. The Studio takes the controls it offers in its designer from it.
- `lang.js` is what the Studio knows of the language: completion, checking, renaming.
- `basic-editor.js` is the Studio, with `worker.js` and `run.js` beside it.

## The Studio by itself

```js
BasicScriptEditor.create(document.getElementById('workbench')).then(function (editor) {
  if (editor) editor.restore();
});
```

`create(element)` puts the workbench into the element and resolves to the editor, or to nothing in a browser that cannot open folders. `restore()` opens what was open the last time. This is the Studio as on the desktop: it opens a folder, and F5 runs the folder's program in a worker.

## The Studio on the application's scripts

An application with scripts of its own calls `editor.attach` in place of `restore`. The scripts are files in a folder the person chooses.

```js
const editor = await BasicScriptEditor.create(document.getElementById('workbench'));

// The person chooses the folder; the browser asks for leave.
const folder = await editor.chooseFolder();

// The application loads its scripts from the folder, as the Studio sees them.
async function load() {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000, globals: { Light: Light } });
  for (const path of await editor.files.sources(folder)) {
    const file = await editor.files.read(path);
    // A script's name is its path within the folder.
    runtime.load(BasicScript.compile(file.text, { name: path.slice(folder.length + 1) }));
  }
  await runtime.run();
  return runtime;
}

const link = await editor.attach({
  runtime: await load(),
  folder: folder,
  name: 'Crossing',
  version: '1',
  world: WORLD,
  createRuntime: createRuntime,
  reload: function () { return load(); }
});
```

The options are those of an application under Node, and mean the same: [Opening the Studio on your scripts](studio-on-your-scripts.md) describes `world`, `reload` and `createRuntime`. From here on the Studio sees every run of the runtime, holds the application's calls at breakpoints, and tells the application when a file was saved. `link.close()` ends it.

- **`editor.chooseFolder()`** asks the person for a folder and resolves to its name, or to nothing if they chose none.
- **`editor.files.sources(folder)`** lists the script files of a folder. **`editor.files.read(path)`** gives `{ text }`. **`editor.files.create(path, text)`** writes a new one.

## An application with forms

An application with forms makes its runtime through the forms runtime and gives each form a place in its own page, as [Forms in your page](forms-in-your-page.md) describes. The Studio then offers its designer for the application's forms, and while it holds a run the application's forms take no clicks.

## To know

- The browser asks for leave to use a folder again after the page is loaded again.
- In a browser, deleting a file is for good.
- A page is one thread. While the Studio holds a script at a breakpoint the page stays alive: the held call waits, and the rest goes on.

## Samples

- [`hosts/page-with-studio`](../../samples/hosts/page-with-studio): a traffic light at a crossing, whose scripts are edited and debugged in the workbench below it while the light runs.
