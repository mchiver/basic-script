# The gate

The language reaches nothing outside a script: no file, no program, no address. A host that wants its scripts to act outside hands them objects that do. The gate is how such an object asks the host, each time, whether the act may happen.

## Asking, and answering

Two halves:

- **The object asks.** When a script calls it, the object calls `runtime.ask(kind, target)` at once and returns the promise, or one that follows from it. The script waits.
- **The host answers** in `host.allow(act)`. Only `true`, at once or as a promise, lets the act go on. A refusal is error 70, Permission denied, in the script.

```vb file=Notes.bas
Option Explicit

Sub Main()
    Debug.Print Notes.Read("shopping")

    On Error Resume Next
    Notes.Remove "shopping"
    If Err.Number = 70 Then Debug.Print "Not allowed to remove: " & Err.Description
    On Error GoTo 0

    Debug.Print Notes.Read("diary")
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

const stored = { shopping: 'milk, eggs', diary: 'a quiet day' };

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    host: {
      print: function (line) { console.log(line); },
      // Asked before every act. This doorman answers by a rule; a real one would ask a person.
      allow: async function (act) {
        console.log('(asked: ' + act.kind + ' "' + act.target + '", from ' + act.script + ' line ' + act.line + ')');
        if (act.kind === 'notes.remove') return false;
        return act.target !== 'diary';
      }
    }
  });

  // An object that acts outside the script: it asks before each act.
  runtime.setGlobal('Notes', {
    Read: function (name) {
      return runtime.ask('notes.read', name).then(function () { return stored[name]; });
    },
    Remove: function (name) {
      return runtime.ask('notes.remove', name).then(function () { delete stored[name]; });
    }
  });

  runtime.load(BasicScript.compile(fs.readFileSync('Notes.bas', 'utf8'), { name: 'Notes.bas' }));
  await runtime.run();
  try {
    await runtime.call('Main', []);
  } catch (error) {
    console.log('The script ended with error ' + error.number + ' at line ' + error.line);
  }
  console.log('Still stored: ' + Object.keys(stored).join(', '));
}

main();
```

```text
(asked: notes.read "shopping", from Notes.bas line 4)
milk, eggs
(asked: notes.remove "shopping", from Notes.bas line 7)
Not allowed to remove: Permission denied: notes.remove shopping
(asked: notes.read "diary", from Notes.bas line 11)
The script ended with error 70 at line 11
Still stored: shopping, diary
```

## What the host is told

`host.allow(act)` gets `{ kind, target, script, line }`:

- **`kind`** and **`target`** are what the object passed to `runtime.ask`. They are the object's own words: `'notes.read'`, `'file.write'`, a path, an address. The engine gives them no meaning.
- **`script`** and **`line`** say where in the script the call comes from.

## What the engine does, and what it leaves to the host

- **It asks every time and remembers nothing.** What a person is shown, and how long an answer holds ("this time", "always", "for this folder"), are the host's to build.
- **A refusal is an ordinary error for the script.** It can handle error 70 with `On Error` and go on, as the example does for the note it may not remove.
- **While a script waits for the answer, its `maxMs` does not run.** A person may take a minute to decide. The act itself counts.
- **A host that gives no `allow` has no gate.** Nothing is asked, and everything proceeds. A host that hands its scripts objects that act outside gives the gate too.

## Objects that are already written

The package [@mchiver/basic-script-access](https://github.com/mchiver/basic-script-access) has objects for files, programs and the internet (`Files`, `Programs`, `Web`) that ask through the gate. It is a package apart: the engine itself ships no object that reaches outside.

## Samples

- [`hosts/doorman`](../../samples/hosts/doorman): an application that keeps notes and has a say each time a script reads one or throws one away.
