# BasicScript

A Visual Basic 5 style scripting language that runs inside a JavaScript program, in a browser or under Node.

**The website: [basic-script.mchiver.com](https://basic-script.mchiver.com)**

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

[Try it in your browser](https://basic-script.mchiver.com/try/index.html), with nothing to install. The website has [the guide](https://basic-script.mchiver.com/guide/getting-started.html), [the language reference](https://basic-script.mchiver.com/reference/language.html), [the forms reference](https://basic-script.mchiver.com/reference/forms.html) and [the samples](https://basic-script.mchiver.com/samples/index.html). The same documents are in this repository: `docs/guide/`, `docs/reference/` and `samples/`.

## Taking it

```
npm install @mchiver/basic-script
```

The package holds the engine, the forms runtime and the command-line runner, and has no dependency. Each version on npm is a tag in the repository, `v` and the number.

## Using it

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

`compile` turns the text of a file into a compiled file, `load` adds it to the program, `run` runs the code outside procedures, and `call` calls a public procedure. Requiring the package adds nothing to the globals of the program.

The guide says the rest, a page each:

| To do this | Read |
|---|---|
| Load, run and call scripts | [The smallest host](https://basic-script.mchiver.com/guide/smallest-host.html) |
| Run scripts in a web page, with script tags | [In a browser](https://basic-script.mchiver.com/guide/browser.html) |
| Hand objects to scripts, and what a script can do with them | [Handing objects to scripts](https://basic-script.mchiver.com/guide/objects.html), [Events](https://basic-script.mchiver.com/guide/events.html) |
| Call into scripts, and list and call what they offer | [Calling into scripts](https://basic-script.mchiver.com/guide/calling.html) |
| Stop a script that never ends, and deal with one that fails | [Limits and scripts that fail](https://basic-script.mchiver.com/guide/limits.html) |
| Let scripts reach files, programs or the internet, behind a question to the host | [The gate](https://basic-script.mchiver.com/guide/gate.html), and [@mchiver/basic-script-access](https://github.com/mchiver/basic-script-access) |
| Hold a script at a line and look at its variables | [A debugger of your own](https://basic-script.mchiver.com/guide/debugger.html) |
| Give scripts windows | [Forms in your page](https://basic-script.mchiver.com/guide/forms-in-your-page.html) |
| Edit and debug your application's scripts in the Studio | [Opening the Studio on your scripts](https://basic-script.mchiver.com/guide/studio-on-your-scripts.html), [The Studio in your page](https://basic-script.mchiver.com/guide/studio-in-your-page.html) |
| Run a script from a terminal: `npx @mchiver/basic-script --call Main file.bas` | [The command line](https://basic-script.mchiver.com/guide/command-line.html) |

## What a host must know

A script cannot reach JavaScript by itself: not the constructors every object leads to, not the names of Node or of a browser, not what hangs on an error or a promise. `tests/walls.test.js` tries the ways out that could be thought of. But what a host hands a script is what the script has:

- **Hand over data with `BasicScript.data(value)`.** It gives a frozen copy that a script can read and can neither change nor call. Use it for every value a script is only meant to read.
- Hand over an object as it is only when the script is meant to act through it. Every member of it, and everything those members return, is then within the script's reach.
- A script reaches files, programs and the internet only through objects the host hands it. Put such objects behind the gate.
- Without `maxMs` a script that waits on the host waits for ever, and without `maxSteps` one that loops never ends. Set both.

## The Studio

The editor and debugger, with a form designer, is in `editor/`: a desktop application, and a library for a web page. It is not in the npm package. See [editor/README.md](editor/README.md), and [the guide](https://basic-script.mchiver.com/guide/studio-editing.html).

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
| `bin/docs.js` | Builds the website in `docs/` (the pages, and for the Try it page a copy of the engine and of the forms runtime in `docs/js/`), publishes it (`node bin/docs.js publish [s3://bucket]`, with the AWS CLI: the bucket is made the same as the site, and the cache in front of it is emptied; the markdown, the template and `docs/specs/` stay behind), and makes its pictures: `node bin/docs.js screenshots` starts the Studio on copies of samples and photographs it, light and dark (it needs `npm install` in `editor`). Not in the npm package. |
| `docs/` | The website: the landing page `index.html`, the Try it page `try/index.html` with `js/try.js`, `template.html`, the style and script, the pictures in `images/`, and every page rendered beside its markdown. |
| `docs/guide/` | The guide. `pages.json` holds the order of its pages and the headings of their groups. The programs of its pages, JavaScript and BASIC, are run by `tests/guide.test.js`; those with forms are loaded and started. |
| `docs/reference/language.md` | The language reference. On the website it is one page a chapter. |
| `docs/reference/forms.md` | How a program turns forms on, and the palette. |
| `docs/specs/basic-spec.md`, `basic-spec-objects.md`, `basic-spec-designer.md` | The specifications the engine was built from. |
| `docs/specs/basic-notes.md` | Notes from building it. |
| `samples/` | Small projects to open, run and read. `samples/README.md` lists them. |
| `editor/` | The Studio (Electron, CodeMirror). Not in the npm package. See [editor/README.md](editor/README.md). |
| `tests/` | The tests. `tests/conformance/` holds the 1,275 conformance programs and what each must print. |

The package on npm holds the engine, the forms runtime, the ways in, the command and the documents of the language and of forms. The tests, the conformance programs and the designer's specification are in the repository only.

## Licence

MIT.
