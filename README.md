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

[docs/language.md](docs/language.md) is the reference. Its examples are run by the tests.

## Taking it

Nothing is published on a registry. A codebase takes the package from the repository, at a version, with a line in its `package.json`:

```json
"dependencies": {
  "basic-script": "github:mchiver/basic-script#v1.1.0"
}
```

Each version is a tag in the repository, `v` and the number.

## Using it under Node

```js
const BasicScript = require('basic-script');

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

By itself a script reaches nothing: no file, no program, no address. A host that wants its scripts to, hands them the access objects, which are apart from the engine, and answers the gate.

```js
const BasicScript = require('basic-script');
const access = require('basic-script/access');

const runtime = new BasicScript.Runtime({
  maxSteps: 1000000,
  maxMs: 10000,
  host: {
    // Asked before every act. Only true, at once or as a promise, lets it go on.
    allow: async function (act) {
      // act = { kind: 'file.read', target: 'C:\\work\\notes.txt', script: 'Example.bas', line: 3 }
      return act.kind === 'file.read';
    }
  }
});
access.install(runtime, { files: { folder: 'C:/work' }, programs: { folder: 'C:/work' }, web: true });
```

`install` gives the scripts each object that is named, with its options or with `true`. One that is not named is not there.

| Object | A script writes | The gate is asked | Options |
|---|---|---|---|
| `Files` | `Files.Read(name)`, `Files.Write name, text` | `file.read` or `file.write`, with the whole path | `folder`: where names that are not whole paths are taken from |
| `Programs` | `Programs.Run(command)` gives what the command printed | `program.run`, with the command | `folder`: where it runs. `timeout`: milliseconds before it is stopped (60000) |
| `Web` | `Web.Get(address)`, `Web.Post(address, text [, type])` give the text of the answer | `web.send`, with the address, and again for each address an answer points on to | `timeout`: milliseconds for one request (30000) |

- **The gate is `host.allow(act)`.** It is asked before each act, every time: the engine remembers no answer. Remembering ("always for this plugin") and asking a person are the host's to build. A host without `allow` refuses everything.
- A refusal is error 70, Permission denied, in the script, which it can handle with `On Error`. A file that is not there is error 53, a folder that is not there 76; a command that fails and an address that answers with a failure are error 440.
- While a script waits for the gate's answer, its `maxMs` does not run. The act itself counts.
- `Files` does not confine a script to its folder: a whole path and `..` are passed on, and the gate is told the path that results. Confining is the gate's answer.
- `Programs.Run` hands the command to the shell of the machine. Whoever allows a command allows all of it.
- A host with objects of its own that act outside puts them behind the same gate: call `runtime.ask(kind, target)` at once when the script calls, and return its promise, or one that follows from it. It resolves when allowed and fails with error 70 when not.
- In a browser only `Web` exists: load `access/web.js` after the engine's files and hand the scripts `BasicScript.access.web(runtime)`. The browser's own rules about other sites still apply.

## Scripts to test against

The package brings its 1,275 conformance programs, in the folder `BasicScript.PROGRAMS`: small `.bas` files in subfolders, some of which are meant to fail. A formatter, an editor or anything else built on the language can run over them. What each must print stays in the repository, with the tests.

## The command line

```
node bin/basic.js [--call Name] [--max-steps N] file.bas [more.bas ...]
```

Compiles the files as one program, runs the code outside procedures in the order given, then calls the procedure named by `--call`. `Debug.Print` goes to standard output, errors to standard error as `file:line:column: message`, and the exit code is then 1.

## What a host must know

A script cannot reach JavaScript by itself: not the constructors every object leads to, not the names of Node or of a browser, not what hangs on an error or a promise. `tests/walls.test.js` tries the ways out that could be thought of. But what a host hands a script is what the script has:

- A script can change a plain object it is handed, and a function inside it is called when a script reads or calls that member; what the function returns reaches the script.
- **Hand over data with `BasicScript.data(value)`.** It gives a copy that a script can read and can neither change nor call: objects and arrays are copied and frozen all the way down, functions are left out, and nothing in the copy leads back to the original. A script that writes to it gets error 440. Use it for every value a script is only meant to read, as a global or as an argument of `runtime.call`.
- Hand over an object as it is only when the script is meant to act through it, and then every member of it, and everything those members return, is within the script's reach.
- A script reaches files, programs and the internet only through objects the host hands it, and the ones of this package ask the host before each act (see above).
- Without `maxMs` a script that waits on the host waits for ever, and without `maxSteps` one that loops never ends. Set both. A single call into the host that does not return cannot be stopped by either.

## Tests

```
npm test                 the engine under Node: unit tests, 1,275 conformance programs, the examples of the reference, the walls, the gate
npm run test:browser     the same conformance programs in a browser
```

The browser tests use Playwright (`npm install`, then `npx playwright install chromium`). To use a browser that is already installed, set `BROWSER_CHANNEL` to `chrome` or `msedge`.

## Folders

| Path | Content |
|---|---|
| `engine/` | The nine files of the engine. `engine/basic.js` says what each holds. |
| `index.js` | The way in under Node. |
| `access/` | What lets scripts reach files, programs and the internet, behind the gate. Apart from the engine. |
| `bin/basic.js` | The command-line runner. |
| `docs/language.md` | The language reference. |
| `docs/basic-spec.md`, `basic-spec-objects.md`, `basic-spec-designer.md` | The specifications the engine was built from. |
| `docs/basic-notes.md` | Notes from building it. |
| `tests/` | The tests. `tests/conformance/` holds the conformance programs and what each must print. |

## Licence

None has been chosen yet.
