# A debugger of your own

A host can hold a script at a line, step through it, and look at its variables. The Studio does this for a person; this page is for a host that wants to do it itself, for a tracer, a teaching tool, or an editor of its own.

## Holding a script

`runtime.debug(options)` makes the debugger of a runtime. Its `pause` function is called each time a script is held, and the script stays held until the host lets it go on.

```vb file=Sum.bas
Option Explicit

Function Half(ByVal n As Long) As Long
    Half = n \ 2
End Function

Sub Main()
    Dim n As Long, total As Long
    n = 20
    Do While n > 2
        n = Half(n)
        total = total + n
    Loop
    Debug.Print "total " & total
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    host: { print: function (line) { console.log('prints: ' + line); } }
  });

  let held = 0;
  const debug = runtime.debug({
    pause: function (at) {
      held += 1;
      // The variables of the innermost procedure, as name=value.
      const locals = at.variables(0)[0].items.map(function (item) { return item.name + '=' + item.value; });
      console.log('line ' + at.line + ' (' + at.reason + ') in ' + at.stack[0].procedure + ': ' + locals.join(', '));
      // Four lines one by one, then let it run to the next breakpoint.
      if (held < 4) debug.stepOver();
      else debug.resume();
    }
  });

  runtime.load(BasicScript.compile(fs.readFileSync('Sum.bas', 'utf8'), { name: 'Sum.bas' }));
  runtime.link();

  // Breakpoints of a file. The answer is the lines that were used.
  console.log('breakpoints on ' + debug.breakpoints('Sum.bas', [8, 14]).join(', '));

  await runtime.run();
  await runtime.call('Main', []);
  console.log('held ' + held + ' times');
}

main();
```

```text
breakpoints on 9, 14
line 9 (breakpoint) in Main: n=0, total=0
line 10 (step) in Main: n=20, total=0
line 11 (step) in Main: n=20, total=0
line 12 (step) in Main: n=10, total=0
line 14 (breakpoint) in Main: n=2, total=17
prints: total 17
held 5 times
```

The order matters:

1. **`runtime.debug(options)`** before the files are loaded.
2. **`runtime.load`** for each file, then **`runtime.link()`**, which puts the program together without running it.
3. **`debug.breakpoints(script, lines)`** for each file. A line with nothing to run moves down to the next that has: line 8 above, the `Dim`, became line 9. The answer says which lines are used.
4. **`runtime.run()`** and the calls.

## What a pause holds

`pause(at)` is given:

| Member | What it is |
| --- | --- |
| `at.reason` | `'breakpoint'`, `'step'`, `'pause'`, `'stop'` or `'error'`. |
| `at.script`, `at.line` | Where the script is held. |
| `at.stack` | The procedures that are running, innermost first, each `{ procedure, script, line }`. |
| `at.variables(frame)` | The variables of one procedure of the stack: `[{ scope, items: [{ name, value, type, ref }] }]`. The scopes are the locals, `Me`, and the variables of the file. |
| `at.expand(ref)` | The parts of an object or an array, for an item that has a `ref`. |
| `at.lookup(frame, name)` | One variable by its name. |
| `at.error` | With the reason `'error'`: the error that nothing handled. |

Values are descriptions as text. Looking runs no code of the script and calls nothing of the host's, with one exception: a JavaScript `Proxy` handed to a script cannot be told from another object, so it is asked for its keys when a person looks at it.

## Letting it go on

| Call | What it does |
| --- | --- |
| `debug.resume()` | Runs to the next breakpoint, or to the end. |
| `debug.stepOver()` | Runs the line, with the procedures it calls, and holds at the next. |
| `debug.stepInto()` | Holds at the first line of a procedure the line calls. |
| `debug.stepOut()` | Runs to the end of the procedure, and holds where it was called. |
| `debug.pause()` | Holds a running script at its next statement. |
| `runtime.abort()` | Ends a held script. |

They can be called inside `pause`, as above, or later: a debugger with a person in front of it returns from `pause`, shows what it was given, and calls one of them when the person presses a key.

## Errors and Stop

- **`pauseOnError: true`**, beside `pause`, also holds a script on an error that nothing handles, with the reason `'error'`, while its variables can still be looked at. Letting it go on ends the call with the error, as without a debugger.
- **A `Stop` statement** holds the script under a debugger, with the reason `'stop'`. Without a debugger it does nothing.

## Time stands still

While a script is held no `maxMs` runs, its own or another call's: a call that waits for the held script is not timed out. `maxSteps` counts statements, and a held script runs none.

## Several calls at once

A host that has several calls running may have several held. `pause` is called for one at a time, and `debug.resume()` and the steps act on that one.

With `runtime.debug({ each: true, ... })` it is called for every call as it is held: `at.run` says which call (the name the host gave it with `{ run }`), and `at.resume()`, `at.stepOver()` and the others act on that call. `debug.pause(run)` holds one named call.

## What it costs

A runtime that has no debugger, or one with nothing to watch for, runs at full speed.

## Samples

- [`hosts/watch`](../../samples/hosts/watch): a script gone through line by line, with the variables that changed printed at each.
