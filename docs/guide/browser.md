# In a browser

The engine is nine plain script files. A page loads them with script tags, with no build step, and has the same `BasicScript.compile` and `BasicScript.Runtime` as a program under Node.

## Loading the engine

Load the nine files in this order. In a project that took the package from npm they are in `node_modules/@mchiver/basic-script/engine`.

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

The namespace is then `globalThis.BasicScript`. Nothing else is added to the page.

A server under Node that hands these files to a browser finds their names, in this order, in `BasicScript.FILES`, and the folder they are in, in `BasicScript.FOLDER`.

## A page that runs a script

This page has a box of BASIC, a button, and a place for what the script prints. Save it as `index.html` beside a copy of the `engine` folder and open it in a browser.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>A page that runs a script</title>
</head>
<body>
  <textarea id="source" rows="8" cols="60">Sub Main()
    Dim i As Long
    For i = 1 To 3
        Debug.Print "Line " &amp; i
    Next
End Sub</textarea>
  <p><button id="run">Run</button></p>
  <pre id="output"></pre>

  <script src="engine/basic.js"></script>
  <script src="engine/lexer.js"></script>
  <script src="engine/parser.js"></script>
  <script src="engine/builtins.js"></script>
  <script src="engine/classes.js"></script>
  <script src="engine/compiler.js"></script>
  <script src="engine/host.js"></script>
  <script src="engine/objects.js"></script>
  <script src="engine/vm.js"></script>
  <script>
    const output = document.getElementById('output');

    async function run() {
      output.textContent = '';
      // A new runtime for each run: nothing is left over from the run before.
      const runtime = new BasicScript.Runtime({
        maxSteps: 5000000,
        maxMs: 5000,
        host: { print: function (line) { output.textContent += line + '\n'; } }
      });
      try {
        const source = document.getElementById('source').value;
        runtime.load(BasicScript.compile(source, { name: 'Page.bas' }));
        await runtime.run();
        if (runtime.has('Main')) await runtime.call('Main', []);
      } catch (error) {
        if (error instanceof BasicScript.CompileError) {
          error.errors.forEach(function (one) { output.textContent += 'Line ' + one.line + ': ' + one.message + '\n'; });
        } else if (error instanceof BasicScript.RuntimeError) {
          output.textContent += 'Error ' + error.number + ' at line ' + error.line + ': ' + error.message + '\n';
        } else {
          throw error;
        }
      }
    }

    document.getElementById('run').addEventListener('click', run);
  </script>
</body>
</html>
```

Pressing Run shows:

```text
Line 1
Line 2
Line 3
```

## A script cannot freeze the page

A page has one thread, and a script runs on it. The engine runs a script in slices of a few milliseconds and gives the page its turn between them, so the page stays alive while a long script runs: it draws, and its buttons answer.

A script that never ends is stopped by the limits. With `maxSteps` it ends with error 1001 after so many statements, with `maxMs` with error 1002 after so many milliseconds. Set both in a page. [Limits and scripts that fail](limits.md) has the detail.

## What a script reaches in a page

Nothing: not `window`, not `document`, not the network. A script sees the language and the objects the page hands it. To let a script draw, change the page or ask a server, the page hands it an object that does so, as the next page describes.

## With a bundler

The engine files are plain scripts and not modules, on purpose: a page needs no build step to use them. A project that bundles its code can `require('@mchiver/basic-script')` as under Node, or copy the nine files to where its pages are served from and load them with script tags.

## Samples

- [`hosts/drawing-board`](../../samples/hosts/drawing-board): a box of BASIC and a canvas. The page hands the script a pen, and survives a loop that never ends.
- [`hosts/page-with-forms`](../../samples/hosts/page-with-forms): a page in which a script's form is drawn. [Forms in your page](forms-in-your-page.md) describes it.
