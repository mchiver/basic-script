# BasicScript: objects and error handling (phase 4)

This extends `docs/specs/basic-spec.md` (the core language, phase 3). Everything there still holds unless this document changes it. The rule for the language is: **Visual Basic 5 for statements and procedures, VB.NET's syntax for the object-oriented parts VB5 lacks.** Where this document is silent, VB5 is the reference for error handling, events and `Collection`, and VB.NET for `Class`, `Inherits`, `Overrides` and `Interface`.

Phase 5 will connect the engine to a host that puts script classes on screen and add `Page` and `Control` blocks on top of what is specified here (section 9 is written with that in mind).

## 1. Classes

```vb
Class Account
    Private mBalance As Currency
    Public Owner As String
    Public Event Changed(ByVal amount As Currency)

    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner
        mBalance = opening
    End Sub

    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property

    Public Sub Deposit(ByVal amount As Currency)
        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"
        mBalance = mBalance + amount
        RaiseEvent Changed(amount)
    End Sub

    Public Overridable Function Describe() As String
        Describe = Owner & ": " & Balance
    End Function
End Class

Dim a As Account
Set a = New Account("Ann", 10)
a.Deposit 5
Debug.Print a.Describe()        ' Ann: 15
```

- `[Public | Private] [MustInherit] Class Name ... End Class` at module level, in any module. A class is visible in every module unless marked `Private`. Classes may be used before the line that defines them. Classes cannot be nested. The same public class name in two modules is a link-time error.
- The body holds only declarations: fields, constants, procedures, properties, events, `Inherits`, `Implements`.
- **Fields**: `Public`, `Private`, `Protected` or `Dim` (which means `Private`), with the types and defaults of ordinary variables, including arrays. `Const` inside a class is a private constant unless marked `Public`.
- **Methods**: `Sub` and `Function`, `Public` unless marked `Private` or `Protected`. `Friend` is accepted and means `Public`.
- **Properties** are written the VB5 way, as up to three procedures of one name: `Property Get Name([params]) [As Type]`, `Property Let Name([params,] value)`, `Property Set Name([params,] value)`, each ending in `End Property`, with `Exit Property`. `obj.Name = v` runs `Let`; `Set obj.Name = v` runs `Set`; reading runs `Get`. A missing accessor is error 438 at run time (or a compile error when the class is known at link time). The three may differ in visibility. Properties may take parameters: `obj.Cell(1, 2) = "x"`.
- **Default member**: one `Property` or `Function` of a class may be marked `Default` (`Public Default Property Get Item(index)`); then `obj(args)` means `obj.Item(args)`, also on the left of an assignment. It must take at least one parameter. For a property, `Default` is written on one accessor (normally the `Get`) and applies to the property as a whole; writing it on several accessors of the same property is allowed. Marking two different members `Default` is a compile error.
- **Constructor**: `Sub New(params)`. `New Name(args)` creates an instance: fields get their defaults, then `Class_Initialize` runs if the class has one (VB5 style, no parameters), then `New`. `New Name` without parentheses passes no arguments. Wrong arguments are errors 449 / 450 as for any call.
- `Class_Terminate` is a compile error: objects are reclaimed by the garbage collector at no predictable moment.
- `Dim a As New Account` and `Dim a As New Account("Ann")` create the instance where the declaration stands. (Deviation: VB5 creates it on first use.)
- **`Me`** is the instance inside its methods. Inside the class, members are reached by bare name or through `Me.`. A local variable or parameter hides a member of the same name.
- **Visibility** is enforced: using a `Private` or `Protected` member from outside is a compile error when the class of the object is known at link time, otherwise error 438 at run time.
- **Typed object variables**: `Dim a As Account` starts as `Nothing` and accepts instances of `Account` and of classes derived from it; `Set` with any other object is error 13. `As Object` and Variants accept any object. Using a member of `Nothing` is error 91.
- **Early binding**: when the receiver of a member access has a declared script class or interface type (a variable, parameter, field or function result declared `As Account`, or `Me`), the member must exist in that class or interface, inherited members included, and be accessible; otherwise it is a compile error. So `Dim a As Animal : Set a = New Dog : a.Bark` is a compile error when only `Dog` has `Bark`; declare the variable `As Object` (or use a Variant) to look members up at run time. Receivers of any other kind are late bound: a missing member is error 438.
- Privacy is per class, not per object: code in a class may use the `Private` members of another instance of the same class, and the `Protected` members of any instance of the class or of a class derived from it.
- A field may be declared `As New`: `Private items As New Collection` gives every instance its own new object when the instance is created, in declaration order with the other field defaults.
- `TypeName(obj)` is the class name. `TypeOf obj Is Name` is True when the object is an instance of that class, of a class derived from it, or of a class implementing that interface; `TypeOf Nothing Is X` is error 91.
- `Is` compares identity: `a Is b`, `a Is Nothing`. `Not a Is Nothing` works as in VB.
- Not supported, each a clear compile error: `Shared` members, `Shadows`, `Overloads` (one procedure per name), nested classes, `Structure`, generics, `Namespace`, `Imports`, `Try ... Catch`, `AddHandler` / `AddressOf`, `Handles`.

## 2. Inheritance

```vb
MustInherit Class Shape
    Public Name As String
    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub
    Public MustOverride Function Area() As Double
    Public Overridable Function Describe() As String
        Describe = Name & " with area " & Area()
    End Function
End Class

Class Circle
    Inherits Shape
    Private r As Double
    Public Sub New(ByVal radius As Double)
        MyBase.New "circle"
        r = radius
    End Sub
    Public Overrides Function Area() As Double
        Area = 3.14159265358979 * r * r
    End Function
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & "!"
    End Function
End Class
```

- Single inheritance: `Inherits Base` is the first statement in the class body. A class cannot inherit from itself, directly or indirectly (compile error).
- A derived class has every field, method, property and event of its bases. `Private` members of a base exist but are not reachable from the derived class's code.
- **Overriding is explicit.** A base method or property must be `Overridable` (or `MustOverride`, or itself `Overrides`) for a derived class to replace it, and the replacement must say `Overrides`. A derived member with the name of a base member without `Overrides`, overriding something not overridable, or `Overrides` with nothing to override, are compile errors. Fields cannot be overridden or redeclared. One name is one member per object: a derived class may not declare a member with the name of any member of a base class, `Private` ones included, except to override it as described here. An override must have the same kind (Sub, Function, each property accessor) and the same number of parameters.
- Calls are **virtual**: `shape.Describe()` and a bare `Area()` inside the base run the most derived override for the actual object.
- `MyBase.Member` inside a class runs the nearest base implementation, not virtually.
- `MustInherit` classes cannot be created with `New` (compile error). `MustOverride` members have a signature line only, no body and no `End`, and are allowed only in a `MustInherit` class. A class that is not `MustInherit` must override every `MustOverride` member it inherits (compile error otherwise).
- **Construction order**: (1) field defaults for the whole chain, including `As New` fields; (2) the argument lists of `MyBase.New` are evaluated, most derived class first (they may use the constructor's own parameters; the object's fields still hold their defaults at that point); (3) `Class_Initialize` of each class, base first; (4) the bodies of `Sub New` (the statements after `MyBase.New`), base first.
- **Constructors chain.** `MyBase.New args`, if present, must be the first statement of `Sub New`. If it is absent, the base's `New` is called first with no arguments; that is a compile error if the base's `New` has required parameters. A class without its own `Sub New` gets one with no parameters that does just this. Field defaults of the whole chain are in place, and `Class_Initialize` of each class has run base-first, before any `New` body runs.
- `Protected` members are reachable from the class and from classes derived from it.

## 3. Interfaces

```vb
Interface IShape
    Function Area() As Double
    Sub Draw(ByVal target)
    Property Get Name() As String
    Property Let Name(ByVal value As String)
End Interface

Class Square
    Implements IShape
    ' ... public members Area, Draw and Name (Get and Let) ...
End Class
```

- `[Public | Private] Interface Name ... End Interface` holds signature lines only: `Sub`, `Function`, `Property Get | Let | Set`, `Event`. No bodies, no fields.
- An interface may extend others: `Inherits IOne, ITwo` as its first statement.
- `Implements IOne, ITwo` in a class (after `Inherits`, before other members; several `Implements` lines are allowed). **A class implements an interface by having a public member of the same name and kind for every member of the interface, with the same number of parameters**; inherited members count. This is checked at link time and each missing or mismatched member is a compile error. (Deviation: neither VB5's `IShape_Area` naming nor VB.NET's per-member `Implements` clause is used.)
- A variable `As IShape` accepts any object whose class implements the interface (or an interface extending it); anything else is error 13. Through such a variable only the interface's members can be used (section 1, early binding).
- `TypeOf obj Is IShape` tests for the interface.
- An interface cannot be created with `New`.

## 4. Events

```vb
Class Timer1
    Public Event Tick(ByVal count As Long, ByRef cancel As Boolean)
    Public Sub Run(ByVal times As Long)
        Dim i As Long, cancel As Boolean
        For i = 1 To times
            RaiseEvent Tick(i, cancel)
            If cancel Then Exit For
        Next
    End Sub
End Class

Dim WithEvents t As Timer1

Sub t_Tick(ByVal count As Long, ByRef cancel As Boolean)
    Debug.Print "tick " & count
    If count = 3 Then cancel = True
End Sub

Set t = New Timer1
t.Run 10            ' prints tick 1, tick 2, tick 3
```

- `[Public] Event Name[(params)]` in a class (or an interface). Events are always public.
- `RaiseEvent Name[(args)]` is allowed in the class that declares the event and in classes derived from it. With no listeners it does nothing.
- **Listening**: a variable declared `WithEvents` at module level or as a field of a class (`Dim | Private | Public WithEvents name As Type`; the type must be a class, an interface, a host type, or `Object`). In the same module or class, every procedure named `name_EventName` is a handler. Handlers attach when an object is `Set` into the variable and detach when the variable is set to another object or `Nothing`. A procedure named `name_Something` where the object has no event `Something` is an ordinary procedure, as in VB; because that is usually a misspelt handler, it produces a **warning** (section 10), not an error.
- Handlers run **synchronously inside `RaiseEvent`**, in the order the listening variables were attached, as ordinary nested calls: `ByRef` parameters let a handler pass a result back, and an error in a handler that the handler does not deal with propagates to the code that raised the event; the remaining handlers of that `RaiseEvent` do not run.
- A handler must take as many parameters as the event has (compile error when the declared type is a script class or interface, else error 450 when the event is raised).
- The same object may be held by several `WithEvents` variables; each gets the events.
- Events raised by **host objects** are covered in section 9.

## 5. Collection and Dictionary

Both are built-in classes, created with `New`.

**`Collection`** (VB5), 1-based:

| Member | Behaviour |
|---|---|
| `Add item [, key] [, before] [, after]` | Appends, or inserts before / after the item given by index or key. A key is text, compared without regard to case; a duplicate key is error 457. Giving both `before` and `after` is error 5. |
| `Item(index | key)` | The item. Default member, so `c(1)` and `c("key")` work. A missing key is error 5; an index outside 1..Count is error 9. |
| `Count` | Number of items. |
| `Remove index | key` | Removes one item; same errors as `Item`. |
| `For Each x In c` | The items in order. |

Items may be any value, including objects and `Nothing`. Named arguments work: `c.Add item:=x, key:="k"`.

**`Dictionary`** (not in VB5; modelled on the Scripting Dictionary that VB programs commonly use):

| Member | Behaviour |
|---|---|
| `Add key, item` | Adds; an existing key is error 457. |
| `Item(key)` | Default member. Reading a missing key adds it with `Empty` and returns `Empty`; assigning (`d("k") = v`, `Set d("k") = obj`) adds or replaces. |
| `Exists(key)` | Boolean. |
| `Remove key` | A missing key is error 32811. |
| `RemoveAll` | Empties it. |
| `Count` | Number of entries. |
| `Keys`, `Items` | 0-based Variant arrays, in insertion order. |
| `CompareMode` | `vbBinaryCompare` (default; keys are case-sensitive) or `vbTextCompare`; can only be set while empty (else error 5). |
| `For Each k In d` | The keys in insertion order. |

Keys may be text or numbers; 1 and "1" are different keys.

`TypeName` gives `Collection` and `Dictionary`. `For Each` over an instance of a user class is error 438.

## 6. Enum

```vb
Enum Colour
    Red = 1
    Green          ' 2
    Blue = 10
    Violet         ' 11
End Enum
```

- `[Public | Private] Enum Name ... End Enum` at module level. Members are constants of type Long: a member without a value is the previous one plus 1, the first is 0. Values are constant expressions and may use earlier members.
- Members are used by bare name (`Red`) or qualified (`Colour.Red`). The enum's name is usable as a type and means `Long`.

## 7. Labels and GoTo

- A label is an identifier followed by `:` at the start of a line, inside a procedure or in module-level code: `Cleanup:`. Labels are local to their procedure; a duplicate label is a compile error.
- `GoTo label` jumps within the same procedure. Jumping to a label that does not exist there is a compile error.
- `GoSub`, `Return`, `On x GoTo`, `On x GoSub` and line numbers stay unsupported (clear compile errors).
- (Deviation carried over from phase 3: a name followed by `:` at the start of a line is always a label, so `Init: Run` is a label `Init` followed by the statement `Run`.)

## 8. Error handling

```vb
Function ReadNumber(ByVal text As String) As Long
    On Error GoTo Failed
    ReadNumber = CLng(text)
    Exit Function
Failed:
    Debug.Print "Error " & Err.Number & ": " & Err.Description
    ReadNumber = -1
End Function
```

- `On Error GoTo label` makes `label` the error handler of the current procedure (or of module-level code). `On Error Resume Next` makes errors continue with the next statement. `On Error GoTo 0` turns handling off. Each is a statement that takes effect when it runs, and lasts until the procedure ends or another `On Error` runs.
- When a run-time error happens in a procedure:
  - with `Resume Next` in force: `Err` is filled in and execution continues with the statement after the one that failed, in that procedure;
  - with a handler in force and not already handling an error: `Err` is filled in and execution jumps to the label; the procedure is now "handling";
  - otherwise the procedure ends and the error passes to its caller, where the same rules apply to the statement that made the call. If no procedure deals with it, the script stops with the `RuntimeError`, as in phase 3.
- While a procedure is handling, a new error in it passes to the caller, whatever `On Error` statements have run since the handler was entered (as in VB5: an `On Error Resume Next` inside a handler takes effect only once handling has ended).
- Handling ends with:
  - `Resume`: run the failed statement again;
  - `Resume Next`: continue with the statement after it;
  - `Resume label`: continue at the label;
  - `Exit Sub | Function | Property`, or running off the end of the procedure.
  `Resume` when not handling is error 20.
- "The statement that failed" is the statement of **this** procedure that was running, which may be a call into another procedure that failed.
- "The next statement" is the one that follows the failed statement in the text of the procedure. After the last statement of a loop body that is the loop's `Next` or `Loop`. When the failed statement is the header of a block (`If ... Then`, `ElseIf`, `Select Case`, `Do While`, `While`, `For`, `For Each`, `With`), the next statement is the first statement inside the block, as in VB: a failed `If` condition under `On Error Resume Next` runs the `Then` part. For a failed `Select Case` expression that is the first statement of the first `Case`; when that case's statements are done, execution continues after `End Select` as usual. When the body of a `For` or `For Each` is entered without its header having completed (the header failed, or a `GoTo` jumped into the body), the body runs once and its `Next` ends the loop; `Err` is not changed by that. (Deviation: VB5 raises error 92 at the `Next`.) A single-line `If` behaves exactly like the block form written on one line: its statements are statements in their own right, so a failure in one continues with the next one on the line, and a failed condition runs the `Then` part.
- **The `Err` object**: `Err.Number` (0 when there is no error; the default member, so `If Err Then` and `Err = 0` work), `Err.Description`, `Err.Source`, `Err.Clear`, `Err.Raise number [, source] [, description]`, and `Err.Line` (extension). `Err.Source` and `Err.Line` say where the error was **raised**: the script name and line of the statement that raised it, in whichever procedure that was (a source given to `Raise` replaces the script name). For errors the engine raises, `Err.Description` begins with the standard text for the number ("Division by zero") and may add detail after a colon.
- `Err` is cleared by `Err.Clear`, by any `Resume`, by any `On Error` statement, and when a procedure that is handling an error is left (by `Exit Sub | Function | Property` or by reaching its end). Leaving a procedure that is not handling an error does not touch `Err`: after a call to a procedure that used `On Error Resume Next` and ended normally, the caller can still test `Err.Number`, and a helper called from a handler does not clear the error being handled. There is one `Err` per running call chain (thread), not per procedure.
- `Err.Raise` raises the error as if it had happened at that statement. The description defaults to the standard text for the number if there is one, else "Application-defined or object-defined error". `vbObjectError` (-2147221504) is defined; numbers must be in Long range and non-zero, else error 5.
- The `Error n` statement is `Err.Raise n`.
- Errors from host code (440) are caught like any other; `Err.Description` is the host's message.
- **Not catchable**: the step limit (1001) and `abort()`. They end the script regardless of `On Error`.
- Error 28 (out of stack space) is catchable in a caller once the stack has unwound.
- A `RuntimeError` that leaves the script carries `number`, `message`, `source` when `Err.Raise` gave one, and the position of the statement that raised it.

## 9. Objects and the host

### 9.1 Script objects seen from JavaScript

A class instance passed to host code, or returned from `runtime.call`, is an opaque JavaScript object: the same object comes back as the same instance. The host works with it through the runtime:

```js
var account = await runtime.create('Account', ['Ann', 10]);   // New Account("Ann", 10)
await runtime.invoke(account, 'Deposit', [5]);                // call a public method, or an Automatable Sub whatever its access
var balance = await runtime.get(account, 'Balance');          // read a public field or property
await runtime.set(account, 'Owner', 'Bob');                   // assign one (Let; use runtime.setObject for Set)
runtime.hasMember(account, 'Describe');                       // does the object's class have a public member of that name?
runtime.members(account);                                     // its public members: [{ name, kind, type, parameters, canRead, canWrite, isAutomatable, access }]
runtime.typeName(account);                                    // 'Account'
runtime.isInstance(account, 'Shape');                         // class, base class or interface test
```

`Collection` and `Dictionary` instances cross as themselves too (not converted to arrays); `runtime.toArray(collection)` gives the items as a JavaScript array.

Module-level variables, for hosts that bind a screen to script state:

```js
await runtime.getVariable('Counter');            // a public module-level variable, by name (any module)
await runtime.setVariable('Counter', 5);
```

Unknown names reject with error 438 / a `RuntimeError`. All of these follow the value conversions of the core specification, section 10.

### 9.2 Host types

The host can give names to kinds of host objects so that scripts can declare variables of them:

```js
new BasicScript.Runtime({
  types: {
    Storage: function (value) { return isAStorage(value); },   // name -> test
    Button:  function (value) { return value && value.Type === 'Button'; }
  },
  resolveType: function (name) { /* optional fallback: return a test function, or undefined */ }
});
```

- `Dim d As Storage` is then valid: the variable starts as `Nothing`, and `Set` with an object the test rejects is error 13. `TypeOf x Is Storage` uses the test.
- A type name is resolved at link time: classes and interfaces of the script first, then built-in types, then host types. An unknown type is a compile error.
- Members of a host-typed variable are late bound (the core specification's host rules).

### 9.3 Events from host objects

A host object can raise events to scripts by defining one more hook:

| Symbol | Called for | Contract |
|---|---|---|
| `BasicScript.hostListen` | a `WithEvents` variable receiving the object | `(eventName, callback)`; subscribe and return a function that unsubscribes, or return `BasicScript.noSuchMember` if the object has no such event. Called once per handler procedure the script defines for that variable. |

- When the host calls `callback(...args)`, the handler procedure runs as a new thread (like `runtime.call`), with the arguments converted from JavaScript. `callback` returns a promise that resolves when the handler has finished and rejects with the `RuntimeError` if it failed.
- An object without the hook, in a `WithEvents` variable that has handler procedures, is error 459.
- A handler procedure whose event the object says it does not have stays an ordinary procedure and produces a warning.
- Unsubscribing happens when the variable is set to something else or to `Nothing`.

### 9.4 Host base classes

A host can offer classes that script classes inherit from. Phase 5 uses this for pages and controls: the page on screen is a host object, and the script's class adds fields, procedures and event handlers to it.

```js
new BasicScript.Runtime({
  hostClasses: {
    FormPage: {
      create: function (className, args) { return makeHostPage(className); },   // may return a promise
      events: ['Load', 'Unload']                                               // optional: event names, for link-time checks
    }
  }
});
```

```vb
Class Home
    Inherits FormPage
    Private visits As Long
    Public Sub Greet()
        visits = visits + 1
        Me.Title = "Visit " & visits        ' Title is a member of the host object
    End Sub
End Class
```

- `Inherits HostName` where the name is a host class (looked up after script classes). The class is then a script class like any other, with one addition: each instance owns a **host base object**, obtained from `create(className, args)` when the instance is created. `args` are the arguments given to `MyBase.New`, or none.
- **Member lookup on the instance**: the script class chain first; a name not found there is looked up on the host base object with the host rules of the core specification (properties, methods, hooks). The early-binding rule of section 1 does not make such a name a compile error: for a class with a host base anywhere in its chain, a member that the script chain does not have is left to run time. So `Me.Title`, a bare `Title` inside the class, and `obj.Title` from outside all reach the host object. `MyBase.Show` reaches it directly.
- **The two are one object to scripts.** The host base object carries a link back to the script instance (`hostObject[BasicScript.scriptSelf]`, set by the engine). Whenever a host object with that link comes into a script (from a global, a member, a call result, an event argument) it is treated as the script instance: `Is`, `TypeOf`, `TypeName` and member lookup all see the script class. The host side can get either from the other: `runtime.hostObjectOf(instance)` and `runtime.scriptObjectOf(hostObject)`.
- When a script instance with a host base object is passed **to** host code (an argument, a value `Set` into a host member or global), the host receives the host base object.
- A class derived from a host class can itself be inherited from, overridden and so on. `Overrides` is not used for host members: a script member simply takes precedence over a host member of the same name for scripts, and the host keeps calling its own.
- **Events of the host base object itself** are handled by procedures named `<selfName>_EventName`, where `selfName` comes from the host class definition (`{ create, events, selfName: 'Page' }`; default `Me`). With `selfName: 'Page'`, `Sub Page_Load()` handles the page's `Load` event, as `Form_Load` does in VB. The engine subscribes these through the host base object's `hostListen` hook when the instance is created.
- **Events of the host base object's members** (for a page: the controls on it) need no `WithEvents` declaration. When the instance is created, for every procedure of the class (and its script base classes) whose name has the form `member_Event`, split at the **last** underscore, where the host base object has a member of that name that is an object with the `hostListen` hook, the engine subscribes the procedure to that event. If the object answers that it has no such event, the procedure stays an ordinary one and a warning is produced.
- **A member may be a script object.** When the member found on the host base object is linked to a script instance (a control backed by a `Control` block, for example), a handler `member_Event` is matched against the **events declared by that instance's class chain first**: if the class declares `Event`, the procedure is attached exactly as a `WithEvents` variable would attach it (it runs synchronously inside the `RaiseEvent`, `ByRef` results and errors included). Only if the class chain has no such event is the host base object of that instance asked through `hostListen`. The same order applies to a `WithEvents` variable that holds a script instance with a host base object: its handlers may be for script events or for host events.
- The host can ask for this binding to be done again after the members of the host base object have changed: `runtime.rebind(instance)` drops the instance's member subscriptions and makes them afresh.
- Handlers subscribed this way run as new threads when the host raises the event, as in section 9.3, with `Me` being the instance.

## 10. JavaScript API additions, in one place

| Call | Purpose |
|---|---|
| `runtime.create(className, args)` | `New`; resolves to the instance |
| `runtime.invoke(object, name, args)` | call a public method, or a `Sub` declared `Automatable` whatever its access; resolves to the result |
| `runtime.get(object, name [, args])`, `runtime.set(object, name, value [, args])`, `runtime.setObject(...)` | read or assign a public field or property |
| `runtime.hasMember(object, name)`, `runtime.typeName(object)`, `runtime.isInstance(object, typeName)` | inspection, synchronous |
| `runtime.members(object)` | the public members of an object of a script class, and its `Automatable` Subs whatever their access, those of its base classes first, synchronous: `[{ name, kind, type, parameters, canRead, canWrite, isAutomatable, access }]`. `kind` is `'field'`, `'property'`, `'method'` or `'event'`; `type` is the name of the declared type (`'Variant'` where none is said, `''` for a Sub and an event, `'String()'` for an array); `parameters` is how many arguments it takes; `isAutomatable` is true for a `Sub` declared `Automatable`, one its author means to be called from outside: `runtime.invoke` calls it whatever its access, which is the one way a host reaches a member that is not public. `access` is `'Public'`, or for such a Sub also `'Protected'` or `'Private'`. Constants and the members of a host base object are not listed. Throws a RuntimeError 438 for what is not an object of a script class, 91 for Nothing. No script code runs. |
| `runtime.toArray(collectionOrDictionary)` | items (or keys) as a JavaScript array |
| `runtime.getVariable(name)`, `runtime.setVariable(name, value)` | public module-level variables |
| `runtime.hasClass(name)`, `runtime.classNames()` | what the loaded modules define |
| `runtime.hostObjectOf(instance)`, `runtime.scriptObjectOf(hostObject)`, `runtime.rebind(instance)` | host base classes |
| options `types`, `resolveType`, `hostClasses` | sections 9.2 and 9.4 |
| option `host.handle(info, start)` | how the handler of a host object's event is started, unless the event is raised during a named run: `info` is `{ event, procedure, script, runtime }`; `start(limits)`, limits as for `call()`, runs the handler and gives its promise, which `handle` returns |
| `runtime.warnings`, option `host.warn(warning)` | non-fatal findings from linking and event binding, each `{ message, script, line, column }`; `host.warn` is called for each as it is found |
| `BasicScript.hostListen`, `BasicScript.scriptSelf` | symbols, sections 9.3 and 9.4 |

`BasicScript.reservedNames` gains the new keywords and `Err`, `Collection`, `Dictionary`.

## 11. New error numbers

20 Resume without error; 438 also for a missing or inaccessible member of a script object; 457 This key is already associated with an element of this collection; 459 Object or class does not support the set of events; 32811 Element not found (Dictionary.Remove). `Err.Raise` may raise any number.

## 12. Tests

As in the core specification, section 11:
- unit tests in `tests/*.test.js` for each feature, including every compile error this document names, visibility, virtual dispatch, constructor chaining, interface checks, event ordering and ByRef results, every `Resume` form inside nested blocks and across calls, `Err` clearing rules, uncatchable errors, and all of section 9 with fake host objects;
- conformance programs under `tests/conformance/` in the same format;
- all phase 3 tests keep passing unchanged. The benchmark must not get slower by more than a fifth.

## 13. Deviations from VB5 and VB.NET, in one place

1. Class syntax is VB.NET's; property syntax is VB5's (`Property Get/Let/Set`).
2. `Dim x As New C` creates the object at the declaration, not on first use.
3. No `Class_Terminate`.
4. An interface is implemented by having matching public members; no `IFace_Member` names and no per-member `Implements` clause.
5. `WithEvents` is allowed at module level, and handlers attach by the VB5 naming rule (`variable_Event`).
6. `RaiseEvent` may be used in derived classes.
7. `Dictionary` is built in.
8. `Err.Line` exists; `Erl` does not.
9. `For Each` over instances of user classes is not supported.
10. `Overloads`, `Shared`, `Shadows`, `Try`, `AddHandler` are not supported.
