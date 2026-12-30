# Calling into scripts

A host calls procedures of a script, reads and sets its variables, and makes and drives objects of its classes. This page goes through each, and through automation: the way a script says which of its procedures are meant to be called from outside.

## Procedures

`runtime.call(name, args)` calls a public `Sub` or `Function` of any loaded file. The arguments are converted as [values cross](objects.md#how-values-cross), and so is the result.

```vb file=Orders.bas
Option Explicit

Public Counter As Long

Function Total(ByVal prices As Variant, ByVal discount As Double) As Double
    Dim price As Variant
    For Each price In prices
        Total = Total + price
    Next
    Total = Round(Total * (1 - discount), 2)
    Counter = Counter + 1
End Function

Function Words(ByVal text As String) As Variant
    Words = Split(text, " ")
End Function
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000, maxMs: 2000 });
  runtime.load(BasicScript.compile(fs.readFileSync('Orders.bas', 'utf8'), { name: 'Orders.bas' }));
  await runtime.run();

  console.log(await runtime.call('Total', [[12.5, 7.25, 30], 0.1]));
  console.log(await runtime.call('Words', ['one two three']));

  // A public variable outside procedures, read and set by name.
  console.log(await runtime.getVariable('Counter'));
  await runtime.setVariable('Counter', 10);
  await runtime.call('Total', [[1], 0]);
  console.log(await runtime.getVariable('Counter'));

  console.log(runtime.has('Total'), runtime.has('Refund'));
}

main();
```

```text
44.78
[ 'one', 'two', 'three' ]
1
11
true false
```

- **`runtime.has(name)`** says whether there is a public procedure of that name, for a host that calls a procedure only where a script has it.
- **`runtime.getVariable(name)`** and **`runtime.setVariable(name, value)`** read and set a public variable declared outside procedures.
- Every call starts with the runtime's limits, counted from its own start. A call can bring limits of its own: `runtime.call(name, args, { maxSteps, maxMs })`.

## Objects of a script's classes

A host can make an object of a class the script declares, and work with it through the runtime. The object the host holds stands for the script's object: handed back to a script, it is the same object.

```vb file=Account.bas
Option Explicit

Class Account
    Public Owner As String
    Private money As Double

    Public Sub New(ByVal owner As String, ByVal opening As Double)
        Me.Owner = owner
        money = opening
    End Sub

    Public Property Get Balance() As Double
        Balance = money
    End Property

    Public Sub Deposit(ByVal amount As Double)
        If amount <= 0 Then Err.Raise 5, , "A deposit is more than nothing"
        money = money + amount
    End Sub

    Public Function Describe() As String
        Describe = Owner & " has " & Format(money, "0.00")
    End Function
End Class
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000, maxMs: 2000 });
  runtime.load(BasicScript.compile(fs.readFileSync('Account.bas', 'utf8'), { name: 'Account.bas' }));
  await runtime.run();

  const account = await runtime.create('Account', ['Ann', 10]);      // New Account("Ann", 10)
  await runtime.invoke(account, 'Deposit', [5]);                     // account.Deposit 5
  console.log(await runtime.get(account, 'Balance'));                // account.Balance
  await runtime.set(account, 'Owner', 'Bob');                        // account.Owner = "Bob"
  console.log(await runtime.invoke(account, 'Describe', []));

  console.log(runtime.typeName(account), runtime.hasMember(account, 'Deposit'), runtime.hasMember(account, 'money'));

  try {
    await runtime.invoke(account, 'Deposit', [-1]);
  } catch (error) {
    console.log('Error ' + error.number + ': ' + error.message);
  }
}

main();
```

```text
15
Bob has 15.00
Account true false
Error 5: A deposit is more than nothing
```

| Call | What it does |
| --- | --- |
| `runtime.create(className, args)` | `New`. Resolves to the object. |
| `runtime.invoke(object, name, args)` | Calls a public method. Resolves to what it returned. |
| `runtime.get(object, name)` | Reads a public field or property. |
| `runtime.set(object, name, value)` | Assigns one. `runtime.setObject` does what `Set` does, for an object. |
| `runtime.hasMember(object, name)` | Whether the object's class has a public member of that name. |
| `runtime.members(object)` | Its public members, as data. See below. |
| `runtime.typeName(object)` | The name of its class. |
| `runtime.isInstance(object, name)` | Whether it is of that class, a class that inherits from it, or one that implements that interface. |
| `runtime.hasClass(name)`, `runtime.classNames()` | What the loaded files declare. |
| `runtime.toArray(collection)` | The items of a `Collection`, or the keys of a `Dictionary`, as an array. |

A `Collection` or a `Dictionary` that a script returns reaches the host as itself, not as an array; `runtime.toArray` gives its items.

## Automation

A host that offers a script's procedures to a person, as a menu or as steps of a task, needs to know which are meant for that. The script says so with the word `Automatable` on a `Sub` of a class. `runtime.members(object)` lists what an object has, and marks those.

```vb file=Robot.bas
Option Explicit

Class Robot
    Public X As Long

    Automatable Sub Forward()
        X = X + 1
    End Sub

    Private Automatable Sub Home()
        X = 0
    End Sub

    Public Function Distance() As Long
        Distance = Abs(X)
    End Function

    Private Sub Recalibrate()
    End Sub
End Class
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({ maxSteps: 100000, maxMs: 2000 });
  runtime.load(BasicScript.compile(fs.readFileSync('Robot.bas', 'utf8'), { name: 'Robot.bas' }));
  await runtime.run();

  const robot = await runtime.create('Robot', []);
  runtime.members(robot).forEach(function (member) {
    console.log(member.kind + ' ' + member.name + (member.isAutomatable ? ' (automatable, ' + member.access + ')' : ''));
  });

  await runtime.invoke(robot, 'Forward', []);
  await runtime.invoke(robot, 'Forward', []);
  console.log('X is ' + await runtime.get(robot, 'X'));
  await runtime.invoke(robot, 'Home', []);
  console.log('X is ' + await runtime.get(robot, 'X'));

  try {
    await runtime.invoke(robot, 'Recalibrate', []);
  } catch (error) {
    console.log('Recalibrate: error ' + error.number);
  }
}

main();
```

```text
field X
method Forward (automatable, Public)
method Home (automatable, Private)
method Distance
X is 2
X is 0
Recalibrate: error 438
```

- **`runtime.members(object)`** gives `[{ name, kind, type, parameters, canRead, canWrite, isAutomatable, access }]`: the public members of the object, and its `Automatable` Subs whatever their access. `kind` is `'field'`, `'property'`, `'method'` or `'event'`.
- **An `Automatable` Sub is reached by `runtime.invoke` whatever its access.** `Home` is private: no other code of the script can call it, and the host can. This is the one way a host reaches a member that is not public.
- **A private Sub without the word stays out of reach**, for the host as for other code.

## Telling runs apart

A host that runs several calls at once can name each, to tell what they print from each other: `runtime.call(name, args, { run: 7 })` makes the script's lines arrive as `host.print(line, 7)`. What a named call starts while it executes, such as a procedure for an event, prints under its name too.

## Samples

- [`hosts/menu`](../../samples/hosts/menu): a robot driven from outside, with a menu made of its `Automatable` Subs.
- [`hosts/formulas`](../../samples/hosts/formulas): text a person wrote turned into functions the application calls.
- [`hosts/plugins`](../../samples/hosts/plugins): procedures called only where a plugin has them.
