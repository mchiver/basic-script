# Events

An object of the host can tell scripts that something happened. The script hears it the way Visual Basic hears a control: a variable declared `WithEvents`, and a procedure named after the variable and the event.

## An event from the host

The script takes the object into a `WithEvents` variable. From then on `device_Measured` is called for the object's event `Measured`.

```vb file=Rules.bas
Option Explicit

Dim WithEvents device As Object

Sub Started()
    Set device = Thermostat          ' from here on the event is heard
End Sub

Sub device_Measured(ByVal degrees As Double)
    If degrees < 18 Then
        Debug.Print degrees & ": too cold"
    Else
        Debug.Print degrees & ": fine"
    End If
End Sub
```

The object says that it has events by a function under the symbol `BasicScript.hostListen`. The engine calls it when a script takes the object into a `WithEvents` variable, once for each procedure the script has for that variable.

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

const listeners = [];
const thermostat = {
  Temperature: 0,
  [BasicScript.hostListen]: function (event, callback) {
    if (event.toLowerCase() !== 'measured') return BasicScript.noSuchMember;
    listeners.push(callback);
    // What is given back takes the listener away again.
    return function () { listeners.splice(listeners.indexOf(callback), 1); };
  }
};

// The application's own side: a new measurement, told to whoever listens.
async function measure(degrees) {
  thermostat.Temperature = degrees;
  for (const listener of listeners.slice()) await listener(degrees);
}

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    globals: { Thermostat: thermostat },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Rules.bas', 'utf8'), { name: 'Rules.bas' }));
  await runtime.run();
  await runtime.call('Started', []);

  await measure(17.4);
  await measure(19.1);
  console.log(listeners.length + ' listener');
}

main();
```

```text
17.4: too cold
19.1: fine
1 listener
```

The contract of `hostListen(event, callback)`:

- **It is asked for one event at a time**, by name. The name is as the script wrote it, so compare without regard to case.
- **It returns a function that takes the listener away again.** The engine calls that when the variable is set to another object or to `Nothing`.
- **It returns `BasicScript.noSuchMember` for an event the object does not have.** The script's procedure then stays an ordinary procedure, and the runtime notes a warning.
- **`callback(...args)` runs the script's procedure**, with the arguments converted from JavaScript. It returns a promise that resolves when the procedure has finished, and rejects with the `RuntimeError` if the script failed.

An object without `hostListen`, taken into a `WithEvents` variable that has procedures, is error 459.

## A script that fails in an event

The promise of `callback` is the host's to await. A host that awaits it learns of a failure and decides what follows: here the application goes on measuring.

```vb file=Faulty.bas
Option Explicit

Dim WithEvents device As Object

Sub Started()
    Set device = Thermostat
End Sub

Sub device_Measured(ByVal degrees As Double)
    Debug.Print 100 \ (degrees - 20)
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

const listeners = [];
const thermostat = {
  [BasicScript.hostListen]: function (event, callback) {
    if (event.toLowerCase() !== 'measured') return BasicScript.noSuchMember;
    listeners.push(callback);
    return function () { listeners.splice(listeners.indexOf(callback), 1); };
  }
};

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    globals: { Thermostat: thermostat },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Faulty.bas', 'utf8'), { name: 'Faulty.bas' }));
  await runtime.run();
  await runtime.call('Started', []);

  for (const degrees of [25, 20, 30]) {
    try {
      for (const listener of listeners.slice()) await listener(degrees);
    } catch (error) {
      if (!(error instanceof BasicScript.RuntimeError)) throw error;
      console.log('The rule failed at line ' + error.line + ': ' + error.message);
    }
  }
}

main();
```

```text
20
The rule failed at line 10: Division by zero
10
```

Each call of `callback` is a call into the script like `runtime.call`: it has the runtime's limits, counted from its own start.

## Warnings

A procedure named for an event the object does not have is not an error: the program runs, and the procedure is never called. The runtime keeps such findings in `runtime.warnings`, each `{ message, script, line, column }`, and calls `host.warn(warning)` for each as it is found, if the host gave one. Show them to whoever writes the scripts.

## Samples

- [`hosts/thermostat`](../../samples/hosts/thermostat): this page as a program, with rules that switch the heating.
- [`hosts/plugins`](../../samples/hosts/plugins): an application that tells each of its plugins what happened, by calling procedures the plugin may or may not have.
