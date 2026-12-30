# The smallest host

A host is a JavaScript program that runs scripts. This page builds the smallest one under Node and says what each of its calls does. The other pages for hosts add to it: objects, events, limits, the gate, debugging.

## Four calls

Save this as `Prices.bas`:

```vb file=Prices.bas
Option Explicit

Const TaxRate = 0.2

Debug.Print "Prices.bas is loaded."

Function WithTax(ByVal net As Double) As Double
    WithTax = Round(net * (1 + TaxRate), 2)
End Function

Sub Main()
    Debug.Print "100 with tax is " & WithTax(100)
End Sub
```

And this as `host.js` beside it:

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  // 1. A runtime: the place where a program lives, with its limits and what the host gives it.
  const runtime = new BasicScript.Runtime({
    maxSteps: 1000000,
    maxMs: 10000,
    host: { print: function (line) { console.log(line); } }
  });

  // 2. Compile a file, and load it into the runtime.
  const source = fs.readFileSync('Prices.bas', 'utf8');
  runtime.load(BasicScript.compile(source, { name: 'Prices.bas' }));

  // 3. Run the code outside procedures.
  await runtime.run();

  // 4. Call procedures.
  await runtime.call('Main', []);
  const gross = await runtime.call('WithTax', [59.9]);
  console.log('The host got ' + gross);
}

main();
```

```text
Prices.bas is loaded.
100 with tax is 120
The host got 71.88
```

- **`new BasicScript.Runtime(options)`** makes a runtime. One runtime holds one program: its files, its variables, and the objects the host gave it. Two runtimes share nothing.
- **`BasicScript.compile(source, { name })`** compiles the text of one file. The name is what error messages and the debugger call the file.
- **`runtime.load(compiled)`** adds a compiled file to the program.
- **`runtime.run()`** links the files that were loaded and runs their code outside procedures, in the order they were loaded. Call it once after loading, before the first `call`. Constants and variables outside procedures get their values here.
- **`runtime.call(name, args)`** calls a public `Sub` or `Function` by name and resolves to what it returned. A `Sub` returns nothing, so the result is `undefined`.

`run` and `call` return promises: a script may wait on the host, and the host is never blocked by a script.

## What the script prints

A script has no terminal. Each line of `Debug.Print` is handed to `host.print(line)`, and the host decides where it goes: the console, a log, a pane of its window. A host that gives no `print` drops the lines.

## Several files, one program

Every file that is loaded into a runtime belongs to the same program. What a file declares `Public`, or declares without a word of access, the other files see.

```vb file=Tools.bas
Option Explicit

Function Shout(ByVal text As String) As String
    Shout = UCase(text) & "!"
End Function
```

```vb file=Start.bas
Option Explicit

Sub Main()
    Debug.Print Shout("two files")
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 1000000,
    host: { print: function (line) { console.log(line); } }
  });
  for (const name of ['Tools.bas', 'Start.bas']) {
    runtime.load(BasicScript.compile(fs.readFileSync(name, 'utf8'), { name: name }));
  }
  await runtime.run();
  await runtime.call('Main', []);
}

main();
```

```text
TWO FILES!
```

A name that no file declares is found when `run` links the program, and is reported as a compile error then.

## A procedure that may not be there

A host often calls a procedure only if the script has it. `runtime.has(name)` says whether there is a public procedure of that name.

```js
if (runtime.has('Started')) await runtime.call('Started', []);
```

Calling a procedure that is not there is a run-time error.

## When the script is wrong

`BasicScript.compile` throws a `BasicScript.CompileError` when the text cannot be compiled. Its `errors` hold a line, a column and a message each.

```js run
const BasicScript = require('@mchiver/basic-script');

const source = 'Option Explicit\nSub Main()\n    total = 1 +\nEnd Sub';
try {
  BasicScript.compile(source, { name: 'Broken.bas' });
} catch (error) {
  if (!(error instanceof BasicScript.CompileError)) throw error;
  error.errors.forEach(function (one) {
    console.log('Broken.bas, line ' + one.line + ', column ' + one.column + ': ' + one.message);
  });
}
```

```text
Broken.bas, line 3, column 16: Expected an expression but found end of line
```

A script that fails while it runs throws a `BasicScript.RuntimeError` out of `run` or `call`. [Limits and scripts that fail](limits.md) has what it carries, and how a host keeps a script from running for ever.

## Requiring it changes nothing

Requiring the package adds nothing to the globals of the program, and a script reaches nothing of Node. What a script can see beyond the language is what the host hands it, which is the next page but one: [Handing objects to scripts](objects.md).

The sample [`hosts/smallest`](../../samples/hosts/smallest) is this page as a program.
