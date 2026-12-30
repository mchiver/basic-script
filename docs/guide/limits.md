# Limits and scripts that fail

A host runs scripts it did not write. One may not compile, one may fail, one may never end. This page says what each looks like to the host, and how the host stays in charge.

## A script that does not compile

`BasicScript.compile` throws a `BasicScript.CompileError`. Its `errors` are every mistake that was found, each `{ message, script, line, column }`. Nothing of the file is loaded.

Some mistakes are only found when the program is put together, such as a call to a procedure that no file has. Those are thrown by `runtime.run()`, as a `CompileError` too.

## A script that fails

A run-time error that the script does not handle with `On Error` is thrown out of `runtime.run` or `runtime.call` as a `BasicScript.RuntimeError`.

```vb file=Shares.bas
Option Explicit

Function Share(ByVal total As Double, ByVal people As Long) As Double
    Share = total / people
End Function

Sub Split(ByVal total As Double, ByVal people As Long)
    Debug.Print "Each pays " & Share(total, people)
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Shares.bas', 'utf8'), { name: 'Shares.bas' }));
  await runtime.run();

  await runtime.call('Split', [90, 4]);
  try {
    await runtime.call('Split', [90, 0]);
  } catch (error) {
    if (!(error instanceof BasicScript.RuntimeError)) throw error;
    console.log('Error ' + error.number + ': ' + error.message);
    console.log('in ' + error.script + ', line ' + error.line);
    error.basicStack.forEach(function (frame) {
      console.log('  at ' + frame.procedure + ' (' + frame.script + ':' + frame.line + ')');
    });
  }

  // The runtime is still good: the failure ended one call, not the program.
  await runtime.call('Split', [90, 3]);
}

main();
```

```text
Each pays 22.5
Error 11: Division by zero
in Shares.bas, line 4
  at Share (Shares.bas:4)
  at Split (Shares.bas:8)
Each pays 30
```

A `RuntimeError` carries:

- **`number`** and **`message`**: the error's number and description, as `Err.Number` and `Err.Description` would give them. [Run-time error numbers](../reference/language.md#run-time-error-numbers) lists them.
- **`script`**, **`line`** and **`column`**: where it happened.
- **`basicStack`**: the procedures that were running, innermost first, each `{ procedure, script, line }`.

An error thrown by the host's own code, inside a function a script called, reaches the script as error 440. If the script does not handle it, the `RuntimeError` that comes out has the original error as its `cause`.

## A script that never ends

Without a limit, a script that loops for ever never returns, and one that waits on the host for ever never returns either. Two limits end them:

- **`maxSteps`** ends a run or a call after so many statements, with error 1001.
- **`maxMs`** ends one after so many milliseconds, with error 1002, whether it computes or waits on the host.

A script cannot catch either with `On Error`. Each call counts from its own start.

```vb file=Loops.bas
Option Explicit

Sub Forever()
    On Error Resume Next
    Do
    Loop
End Sub

Function Count(ByVal upTo As Long) As Long
    Dim i As Long
    For i = 1 To upTo
        Count = Count + 1
    Next
End Function
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function attempt(label, promise) {
  try {
    console.log(label + ': ' + await promise);
  } catch (error) {
    console.log(label + ': ' + error.constructor.name + ' ' + (error.number || '') + ' ' + error.message);
  }
}

async function main() {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000, maxMs: 2000 });
  runtime.load(BasicScript.compile(fs.readFileSync('Loops.bas', 'utf8'), { name: 'Loops.bas' }));
  await runtime.run();

  await attempt('Forever', runtime.call('Forever', []));
  await attempt('Count to 1000', runtime.call('Count', [1000]));

  // A call may bring limits of its own.
  await attempt('Count to a million', runtime.call('Count', [1000000]));
  await attempt('Count to a million, with room', runtime.call('Count', [1000000], { maxSteps: 10000000 }));

  // One call stopped from outside, with the signal of an AbortController.
  const controller = new AbortController();
  setTimeout(function () { controller.abort(); }, 50);
  await attempt('Forever, stopped by the host', runtime.call('Forever', [], { maxSteps: Infinity, maxMs: Infinity, signal: controller.signal }));
}

main();
```

```text
Forever: RuntimeError 1001 Step limit exceeded: the script ran more than 100000 statements
Count to 1000: 1000
Count to a million: RuntimeError 1001 Step limit exceeded: the script ran more than 100000 statements
Count to a million, with room: 1000000
Forever, stopped by the host: AbortError  The program was aborted
```

- **Limits for one call**: `runtime.call(name, args, { maxSteps, maxMs })` and `runtime.run({ maxSteps, maxMs })`.
- **Stopping one call**: `runtime.call(name, args, { signal })`, with the `signal` of an `AbortController`. The call rejects with a `BasicScript.AbortError`. Other calls go on, and the variables of the program stay as they are.
- **Stopping everything**: `runtime.abort()`.

Set both limits. Without `maxMs` a script that waits on the host waits for ever, and without `maxSteps` one that loops never ends. One thing neither can end: a single call into the host's code that does not return.

## How deep calls may go

A procedure that calls itself without end is stopped by the engine before it can exhaust the host: error 28, Out of stack space, after 500 calls within each other. The option `maxCallDepth` of a runtime sets another number.

## One runtime for each thing that must not spoil another

A failure ends a call and leaves the runtime usable: variables outside procedures keep what they held. Where one script must not be able to spoil another's state, give each a runtime of its own. Two runtimes share nothing, and a runtime costs little.

## Samples

- [`hosts/runaway`](../../samples/hosts/runaway): scripts that do not compile, fail, never end, wait for ever, and one the application stops itself.
- [`hosts/formulas`](../../samples/hosts/formulas): many small pieces of code, where one that is wrong does not stop the others.
- [`hosts/plugins`](../../samples/hosts/plugins): a runtime for each plugin.
