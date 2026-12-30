# Handing objects to scripts

A script sees the language and nothing else. Whatever more it is to see, the host hands it: an object by a name. This page says how, what a script can then do with the object, and how to hand over something a script must not change.

## An object by a name

The `globals` of a runtime are the objects its scripts see by name. A script uses such a name like a variable of its own.

```vb file=Rules.bas
Option Explicit

Sub Main()
    Debug.Print "It is " & Thermostat.Temperature & " degrees in the " & Thermostat.Room & "."
    Thermostat.Target = 21.5
    If Thermostat.Temperature < Thermostat.Target Then Thermostat.Switch True
    Debug.Print Thermostat.Describe
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

// The application's own object. The script sees it as "Thermostat".
const thermostat = {
  Room: 'kitchen',
  Temperature: 18.5,
  Target: 20,
  Heating: false,
  _serial: 'T-4471',
  Switch: function (on) {
    thermostat.Heating = (on === true);
    console.log('(the application switches the heating ' + (thermostat.Heating ? 'on' : 'off') + ')');
  },
  Describe: function () {
    return 'Target ' + thermostat.Target + ', heating ' + (thermostat.Heating ? 'on' : 'off');
  }
};

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    maxMs: 2000,
    globals: { Thermostat: thermostat },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Rules.bas', 'utf8'), { name: 'Rules.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  console.log('The application sees the target ' + thermostat.Target + '.');
}

main();
```

```text
It is 18.5 degrees in the kitchen.
(the application switches the heating on)
Target 21.5, heating on
The application sees the target 21.5.
```

What a script can do with an object it was handed:

- **Read a member**: `Thermostat.Temperature`. Names are found without regard to case, as everywhere in BASIC.
- **Assign a member**: `Thermostat.Target = 21.5` sets the JavaScript property. The member must exist already; assigning to one that does not is error 438.
- **Call a function**: `Thermostat.Switch True`. The arguments arrive as JavaScript values, and what the function returns reaches the script. A function that returns a promise is waited for.
- **Read a function**: `Thermostat.Describe` calls it with no arguments. BASIC does not tell `obj.Count` from `obj.Count()`.
- **Not see some members**: a member whose name starts with `_`, and `constructor`, `prototype` and `__proto__`, are never visible. The script above cannot read `_serial`: a name of the language does not begin with `_`.

A global can be added or replaced later with `runtime.setGlobal(name, value)`. A global that is a function is called like a procedure of the language.

## A property with code behind it

A member with `get` and `set`, as JavaScript writes them, is a property to the script, and the host's code runs when it is read and when it is assigned.

```vb file=Topic.bas
Option Explicit

Sub Main()
    Room.Topic = "  the weather  "
    Debug.Print "[" & Room.Topic & "]"
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

let topic = '';
const room = {
  get Topic() { return topic; },
  set Topic(text) { topic = String(text).trim(); }
};

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    globals: { Room: room },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Topic.bas', 'utf8'), { name: 'Topic.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
}

main();
```

```text
[the weather]
```

## How values cross

| From JavaScript | In BASIC | | From BASIC | In JavaScript |
| --- | --- | --- | --- | --- |
| number, string, boolean | the same | | number, text, `Boolean` | the same |
| `undefined` | `Empty` | | `Empty` | `undefined` |
| `null` | `Nothing` | | `Nothing`, `Null` | `null` |
| `Date` | a date | | a date | `Date` |
| array | an array from 0, its items converted | | array | an array |
| promise | waited for, then converted | | | |
| any other object, a function | an object | | an object | the same object |

A script walks an array of the host with `For Each`, or by index from 0 with `UBound` for the last. An error thrown by the host's code reaches the script as error 440 with the host's message, which the script can handle with `On Error`.

## Data a script may read and not change

An object handed over as it is can be changed by the script: that is what the thermostat above wants. For values a script is only meant to read, hand over a copy made by `BasicScript.data(value)`. Objects and arrays are copied and frozen all the way down, functions are left out, and nothing in the copy leads back to the original.

```vb file=Report.bas
Option Explicit

Sub Report(ByVal shop As Object)
    Dim sale As Variant, total As Double
    For Each sale In Today.Sales
        total = total + sale.Quantity * sale.Price
    Next
    Debug.Print shop.Name & " sold for " & Format(total, "0.00") & " on " & Today.Date
End Sub

Sub Tamper()
    On Error Resume Next
    Today.Sales(0).Quantity = 300
    Debug.Print "Tamper: error " & Err.Number
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

const sales = [
  { Item: 'tea', Quantity: 3, Price: 2.5 },
  { Item: 'cake', Quantity: 1, Price: 4.25 }
];

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    globals: { Today: BasicScript.data({ Date: '2027-02-15', Sales: sales }) },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Report.bas', 'utf8'), { name: 'Report.bas' }));
  await runtime.run();
  // An argument of a call is handed over the same way.
  await runtime.call('Report', [BasicScript.data({ Name: 'The Corner Cafe' })]);
  await runtime.call('Tamper', []);
  console.log('The till still has ' + sales[0].Quantity + ' tea.');
}

main();
```

```text
The Corner Cafe sold for 11.75 on 2027-02-15
Tamper: error 440
The till still has 3 tea.
```

The rule for a host:

- **Hand over data with `BasicScript.data`**, as a global or as an argument, whenever the script is only meant to read it.
- **Hand over an object as it is only when the script is meant to act through it.** Then every member of it, and everything those members return, is within the script's reach.

A script cannot reach JavaScript by itself: not the constructors every object leads to, not the names of Node or of a browser. What the host hands it is what it has.

## Names for kinds of objects

A host can give names to its kinds of objects, so that a script can declare a variable of one. Each name comes with a test that says whether a value is of that kind.

```vb file=Typed.bas
Option Explicit

Sub Main()
    Dim device As Sensor
    Debug.Print device Is Nothing
    Set device = Hall
    Debug.Print TypeOf device Is Sensor
    Debug.Print device.Reading

    On Error Resume Next
    Set device = Desk
    Debug.Print "A desk is no sensor: error " & Err.Number
End Sub
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 100000,
    types: {
      Sensor: function (value) { return value !== null && typeof value === 'object' && value.Kind === 'sensor'; }
    },
    globals: {
      Hall: { Kind: 'sensor', Reading: 19 },
      Desk: { Kind: 'furniture' }
    },
    host: { print: function (line) { console.log(line); } }
  });
  runtime.load(BasicScript.compile(fs.readFileSync('Typed.bas', 'utf8'), { name: 'Typed.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
}

main();
```

```text
True
True
19
A desk is no sensor: error 13
```

Without such a name a script declares the variable `As Object`, which holds any object.

## More control over how an object is seen

An object can decide for itself what its members are, by a function under one of these symbols. Each may return a promise.

| Symbol | Called for | What it gets and gives |
| --- | --- | --- |
| `BasicScript.hostGet` | `obj.Name`, `obj.Name(args)` | `(name, args)`. Returns the value, or `BasicScript.noSuchMember` to let the ordinary lookup go on. |
| `BasicScript.hostSet` | `obj.Name = value` | `(name, value)`. Returns `true` if it took the value. |
| `BasicScript.hostCall` | `obj(args)` | `(args)`. Returns the value. |
| `BasicScript.hostLet` | `obj(args) = value` | `(args, value)`. |
| `BasicScript.hostEnumerate` | `For Each item In obj` | `()`. Returns something that can be walked. |
| `BasicScript.hostListen` | a `WithEvents` variable that takes the object | `(event, callback)`. See [Events](events.md). |

## Samples

- [`hosts/thermostat`](../../samples/hosts/thermostat): an object with properties, methods and an event.
- [`hosts/till`](../../samples/hosts/till): the same records handed over with `BasicScript.data`, and as they are.
- [`hosts/plugins`](../../samples/hosts/plugins): an object for each of several programs, with a property that has code behind it.
