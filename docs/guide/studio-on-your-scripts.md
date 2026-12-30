# Opening the Studio on your scripts

The Studio is the editor and debugger of BasicScript. Started by itself it opens a folder and runs what is in it. Started by an application, it works on that application's scripts as they run there: it knows the application's objects, shows the runs the application starts, and holds them at breakpoints.

This page is for an application under Node. An application in a web page has the Studio in the page: see [The Studio in your page](studio-in-your-page.md).

## What connects them

The application and the Studio are two programs with a pipe between them. The application's end is `adapter.js`, which comes with the package:

```js
const adapter = require('@mchiver/basic-script/adapter');
```

The Studio is in the [repository](https://github.com/mchiver/basic-script), in the folder `editor`, and not in the npm package. It is set up there with `npm install` and `npm run build`.

## The application's side

```js
const link = await adapter.listen({
  path: adapter.pipeName(),      // a name for the pipe that nobody else has
  runtime: runtime,              // the runtime the application runs its scripts in
  name: 'Thermostat',            // of the application
  version: '1',
  folder: FOLDER,                // where the scripts are, as files
  world: WORLD,                  // what the application hands its scripts, described
  createRuntime: createRuntime,  // a new runtime, for text the Studio runs without saving
  reload: reload                 // the Studio saved these files: what now?
});

// Then start the Studio on the pipe.
spawn(process.execPath, [path.join(STUDIO, 'tools', 'start.js'), '--pipe', link.path], { stdio: 'inherit' });
```

From here on the Studio sees every `run`, `call`, `create` and `invoke` of the runtime, and the procedures that events of host objects start. Nothing else of the application changes: it goes on calling its runtime as before.

- **`folder`** holds the scripts as files. A script's name, given to `BasicScript.compile` as `{ name }`, is its path within the folder: the Studio finds the file by it.
- **`link.path`** is the pipe's name, to start the Studio with.
- **`link.close()`** ends the connection.

## The world

The engine needs no description of the application's objects: it finds their members when a script uses them. A person writing a script does need one. The `world` describes what the application hands its scripts, and the Studio completes `Thermostat.` from it, shows the descriptions, and underlines a member that is not there.

```js
const WORLD = {
  globals: [{ name: 'Thermostat', type: 'ThermostatDevice', description: 'The thermostat of the house.' }],
  types: [{
    name: 'ThermostatDevice',
    description: 'A thermostat: it measures, and it switches the heating.',
    members: [
      { name: 'Temperature', type: 'Double', readOnly: true, description: 'The last measurement, in degrees.' },
      { name: 'Target', type: 'Double', description: 'The temperature that is wanted.' },
      { name: 'Switch', kind: 'method', params: ['isOn As Boolean'], description: 'Switches the heating on or off.' },
      { name: 'Measured', kind: 'event', params: ['degrees As Double'], description: 'Raised with every measurement.' }
    ]
  }]
};
```

`link.setWorld(world)` gives the Studio a new one, when what the application offers changes.

## When a file is saved

`reload(names)` is called when the Studio saved, made, renamed or deleted files of the folder. The application decides what that means:

- **To take the change now**, it loads the folder into a new runtime, runs the code outside procedures, and returns that runtime, or a promise of it. It becomes the live one. Variables outside procedures start afresh; calls that are already going finish on the old runtime.
- **To leave things as they are**, it returns nothing.
- **If the new scripts do not load**, it throws. The error is shown to the person editing, and the old runtime stays.

```js
async function reload(names) {
  const runtime = newRuntime();
  for (const name of scriptFiles()) {
    runtime.load(BasicScript.compile(fs.readFileSync(path.join(FOLDER, name), 'utf8'), { name: name }));
  }
  await runtime.run();
  return runtime;
}
```

## Running what is not saved

`createRuntime()` returns a new runtime for text the Studio runs without saving it: F5 in the Studio, on a file that was changed. Give it objects that do no harm. The thermostat of the sample hands such a run a thermostat that switches nothing.

## What the person in the Studio can do

- Read and change the application's scripts, with completion and checking for the application's own objects.
- See each run the application starts, and what it prints.
- Set a breakpoint and hold the application's own call there, step, and look at its variables. The application's other work goes on meanwhile; only the held call waits.
- Save, and have the application load the scripts again.

A runtime has one debugger at a time. A debugger the application made itself with `runtime.debug()` holds nothing while the Studio is connected, and is put back when the connection closes.

## The Runner

The same application with `--runner` in place of the editor is a console: it shows every run the application reports and what it prints, and can stop them. It has no editor and no debugger.

## The protocol

What goes over the pipe is described in [`editor/PROTOCOL.md`](../../editor/PROTOCOL.md), for a front end of your own. The head of [`adapter.js`](../../adapter.js) describes the application's half.

## Samples

- [`hosts/with-studio`](../../samples/hosts/with-studio): a thermostat that measures every three seconds, with the Studio opened on its rules.
