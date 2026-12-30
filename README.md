# BasicScript

A Visual Basic 5 style scripting language that runs inside a JavaScript program, in a browser or under Node.

The program that runs the scripts is the host. It compiles script files, loads them into a runtime, and calls their procedures. A script sees the language, and whatever objects the host hands it. It sees nothing else of JavaScript, the browser or Node.

The engine is nine plain script files with no dependency. It was built inside [WebStarter](https://github.com/mchiver/webstarter) and moved here so that more than one codebase can use it.

## The language

Visual Basic 5 for statements and procedures, VB.NET's syntax for classes, inheritance and interfaces, `Collection`, `Dictionary` and `On Error`.

```vb
Option Explicit

Function Describe(ByVal degrees As Double) As String
    Select Case degrees
        Case Is < 0:  Describe = "freezing"
        Case 0 To 15: Describe = "cool"
        Case Else:    Describe = "warm"
    End Select
End Function

Sub Main()
    Debug.Print "12.5 is " & Describe(12.5)
End Sub
```

[docs/reference/language.md](docs/reference/language.md) is the reference. Its examples are run by the tests.

`docs/` is the website: a landing page, a page to try scripts in, a guide, the reference and the samples. `npm run docs` renders it.

## Taking it

```
npm install @mchiver/basic-script
```

Each version on npm is a tag in the repository, `v` and the number. The numbering began again at 0.1.0 when the package took this name.

## Using it under Node

```js
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 1000000,
    maxMs: 10000,
    globals: { Plan: BasicScript.data({ Title: 'Plugins', Threads: 3 }) },
    host: { print: function (line) { console.log(line); } }
  });
  const source = 'Function Summary()\n  Summary = Plan.Title & ": " & Plan.Threads & " threads"\nEnd Function';
  runtime.load(BasicScript.compile(source, { name: 'Example.bas' }));
  await runtime.run();                                  // the code outside procedures
  console.log(await runtime.call('Summary', []));       // Plugins: 3 threads
}

main();
```

- `BasicScript.compile(source, { name })` compiles one file. It throws a `BasicScript.CompileError`, whose `errors` hold a line and a message each.
- `runtime.load(...)` adds a compiled file to the program. Several files form one program.
- `runtime.run()` runs the code outside procedures. `runtime.call(name, args)` calls a public procedure. `runtime.has(name)` says whether there is one.
- A script that fails throws a `BasicScript.RuntimeError` with `number`, `message`, `script`, `line` and `basicStack`.
- `maxSteps` stops a run or a call after so many statements, with error 1001. `maxMs` stops one after so many milliseconds, with error 1002, whether it computes or waits on the host. A script cannot catch either. Each call counts from its own start.
- A call may bring limits of its own: `runtime.call(name, args, { maxSteps, maxMs })`, and `runtime.run({ maxSteps, maxMs })`.
- `runtime.abort()` stops everything from outside.
- One call can be stopped alone: `runtime.call(name, args, { signal })`, or `runtime.run({ signal })`, with the `signal` of an `AbortController`. It rejects with `BasicScript.AbortError`; other calls go on and module variables stay as they are.
- A call can be named, to tell what it prints from the rest: `runtime.call(name, args, { run: 7 })` makes `host.print(line, 7)`. A named call has a print line of its own.
- What a call starts while it executes, such as a handler for an event, is stopped with it and prints under its name. What the host starts later, when the script is waiting or has finished, is not part of it.
- `globals` are the objects the scripts see by name. Members named `constructor`, `prototype`, `__proto__`, or starting with `_`, are never visible to a script.

Requiring the package adds nothing to the globals of the program.

## Using it in a browser

Load the nine files with script tags, in this order. The namespace is then `globalThis.BasicScript`, with the same `compile` and `Runtime`.

```html
<script src="engine/basic.js"></script>
<script src="engine/lexer.js"></script>
<script src="engine/parser.js"></script>
<script src="engine/builtins.js"></script>
<script src="engine/classes.js"></script>
<script src="engine/compiler.js"></script>
<script src="engine/host.js"></script>
<script src="engine/objects.js"></script>
<script src="engine/vm.js"></script>
```

A host under Node that serves these files to a browser finds their names and folder in `BasicScript.FILES` and `BasicScript.FOLDER`.

## Letting scripts reach outside

The language reaches nothing outside a script: no file, no program, no address. It ships no object that does. A host that wants its scripts to reach outside hands them objects of its own, or the ones of [@mchiver/basic-script-access](https://github.com/mchiver/basic-script-access) (`Files`, `Programs`, `Web`), which is a package apart.

What the engine has is the gate, which carries a question from such an object to the host:

```js
const runtime = new BasicScript.Runtime({
  host: {
    // Asked before every act. Only true, at once or as a promise, lets it go on.
    allow: async function (act) {
      // act = { kind: 'door.open', target: 'the cellar', script: 'Example.bas', line: 3 }
      return act.target !== 'the cellar';
    }
  }
});

runtime.setGlobal('Door', {
  Open: function (what) {
    return runtime.ask('door.open', what).then(function () { return 'opened ' + what; });
  }
});
```

- An object that acts outside calls `runtime.ask(kind, target)` at once when the script calls it, and returns its promise, or one that follows from it. The script waits.
- The host is asked through `host.allow(act)` and told the kind, the target, and the script and line the call comes from. A refusal is error 70, Permission denied, in the script, which it can handle with `On Error`.
- The engine asks every time and remembers nothing. What the person is shown, and how long an answer holds ("this time", "always"), are the host's to build.
- While a script waits for the answer, its `maxMs` does not run. The act itself counts.
- **A host that gives no `allow` has no gate:** nothing is asked and everything proceeds. A host that hands its scripts objects that act outside gives the gate too.

## Debugging

A host can hold a script at a line, step through it and look at its variables:

```js
const debug = runtime.debug({
  pause: function (at) {
    // at = { reason: 'breakpoint' | 'step' | 'pause' | 'stop' | 'error', script, line, stack, error }
    console.log(at.stack[0].procedure, at.line, at.variables(0));
    debug.stepOver();     // or resume(), stepInto(), stepOut(); at once or later
  },
  pauseOnError: true      // also hold on an error that nothing handles
});
runtime.load(BasicScript.compile(source, { name: 'Example.bas' }));
runtime.link();
debug.breakpoints('Example.bas', [3]);   // returns the lines used: one with nothing to run moves down
```

- `debug.pause()` holds a running script at its next statement; `runtime.abort()` ends a held one.
- A `Stop` statement holds the script under a debugger, with the reason `'stop'`; without one it does nothing.
- `at.variables(frame)` gives `[{ scope, items: [{ name, value, type, ref }] }]`, `at.expand(ref)` the parts of an object or array, and `at.lookup(frame, name)` one variable. Values are descriptions as text. Looking runs no script code and calls nothing of the host's, with one exception: a JavaScript `Proxy` handed to a script cannot be told from another object, so it is asked for its keys, by its own functions, when a person looks at it. One that throws is shown with nothing inside.
- While a script is held no `maxMs` runs, its own or another call's: one that waits for the held script is not timed out.
- Several calls can be held at once. `pause` is called for one at a time, and `debug.resume()` and the steps act on that one. With `runtime.debug({ each: true, ... })` it is called for every one as it is held: `at.run` says which call, and `at.resume()`, `at.stepOver()` and the others act on it. `resume` is given the `at` that is over.
- `debug.pause(run)` holds one named call at its next statement.
- A Runtime that has no debugger, or one with nothing to watch for, runs at full speed.

## Working with the editor

Under Node, `require('@mchiver/basic-script/adapter')` lets an application give a front end its runs and its debugger over a pipe (`editor/PROTOCOL.md`). The application's scripts are files in a folder. The head of `adapter.js` says how it is used.

## The command line

```
npx @mchiver/basic-script [--call Name] [--max-steps N] file.bas [more.bas ...]
```

Installed, the command is `basic-script`. In the repository it is `node bin/basic.js`.

Compiles the files as one program, runs the code outside procedures in the order given, then calls the procedure named by `--call`. `Debug.Print` goes to standard output, errors to standard error as `file:line:column: message`, and the exit code is then 1.

## What a host must know

A script cannot reach JavaScript by itself: not the constructors every object leads to, not the names of Node or of a browser, not what hangs on an error or a promise. `tests/walls.test.js` tries the ways out that could be thought of. But what a host hands a script is what the script has:

- A script can change a plain object it is handed, and a function inside it is called when a script reads or calls that member; what the function returns reaches the script.
- **Hand over data with `BasicScript.data(value)`.** It gives a copy that a script can read and can neither change nor call: objects and arrays are copied and frozen all the way down, functions are left out, and nothing in the copy leads back to the original. A script that writes to it gets error 440. Use it for every value a script is only meant to read, as a global or as an argument of `runtime.call`.
- Hand over an object as it is only when the script is meant to act through it, and then every member of it, and everything those members return, is within the script's reach.
- A script reaches files, programs and the internet only through objects the host hands it. This package has none. Put such objects behind the gate (see above).
- Without `maxMs` a script that waits on the host waits for ever, and without `maxSteps` one that loops never ends. Set both. A single call into the host that does not return cannot be stopped by either.

## Tests

```
npm test                 the engine under Node: unit tests, 1,275 conformance programs, the examples of the reference and of the guide, the walls, the gate
npm run test:browser     the same conformance programs in a browser, and the forms drawn in one
npm run docs             renders the website in docs/ and checks every link and image
```

The browser tests use Playwright (`npm install`, then `npx playwright install chromium`). To use a browser that is already installed, set `BROWSER_CHANNEL` to `chrome` or `msedge`.

## Folders

| Path | Content |
|---|---|
| `engine/` | The nine files of the engine. `engine/basic.js` says what each holds. |
| `index.js` | The way in under Node. |
| `forms/`, `forms.js` | The forms runtime: what a control is, the default palette of controls, and what draws a form in a place of a page, with its stylesheet `forms/forms.css`. A program that wants forms loads it beside the engine. `forms.js` is the way in under Node. Open `forms/gallery.html` in a browser to see every control. |
| `bin/basic.js` | The command-line runner. |
| `bin/docs.js` | Builds the website in `docs/` (the pages, and for the Try it page a copy of the engine and of the forms runtime in `docs/js/`), publishes it (`node bin/docs.js publish [s3://bucket]`, with the AWS CLI; the markdown, the template and `docs/specs/` stay behind), and makes its pictures: `node bin/docs.js screenshots` starts the Studio on copies of samples and photographs it, light and dark (it needs `npm install` in `editor`). Not in the npm package. |
| `docs/` | The website: the landing page `index.html`, the Try it page `try/index.html` with `js/try.js`, `template.html`, the style and script, the pictures in `images/`, and every page rendered beside its markdown. |
| `docs/guide/` | The guide. `pages.json` holds the order of its pages and the headings of their groups. The programs of its pages, JavaScript and BASIC, are run by `tests/guide.test.js`; those with forms are loaded and started. |
| `docs/reference/language.md` | The language reference. On the website it is one page a chapter. |
| `docs/reference/forms.md` | How a program turns forms on, and the palette. |
| `docs/specs/basic-spec.md`, `basic-spec-objects.md`, `basic-spec-designer.md` | The specifications the engine was built from. |
| `docs/specs/basic-notes.md` | Notes from building it. |
| `editor/` | A desktop editor for the language (Electron, CodeMirror). Not in the npm package. See [editor/README.md](editor/README.md). |
| `tests/` | The tests. `tests/conformance/` holds the 1,275 conformance programs and what each must print. |

The package on npm holds the engine, the forms runtime, the ways in, the command and the documents of the language and of forms. The tests, the conformance programs and the designer's specification are in the repository only.

## Licence

MIT.
