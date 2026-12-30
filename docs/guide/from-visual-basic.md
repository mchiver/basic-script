# Coming from Visual Basic

BasicScript follows one rule: Visual Basic 5 for statements and procedures, and VB.NET's syntax for the object-oriented parts that Visual Basic 5 lacks. Whichever of the two you know, most of what you write will work as you expect. This page is the short list of what will surprise you. The reference has the full one: [Differences from Visual Basic](../reference/language.md#differences-from-visual-basic).

## If you know Visual Basic 5 or 6, or VBA

**A program is plain text files.** There is no project file, and there are no `.frm` or `.cls` files. A class is a `Class ... End Class` block in any file, and a form is a `Page` block. Statements may stand outside procedures, and run when the program is loaded.

**A class has a constructor with arguments**, and can inherit:

```vb run
Option Explicit

Class Animal
    Public Name As String

    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub

    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class

Class Dog
    Inherits Animal

    Public Sub New(ByVal name As String)
        MyBase.New name
    End Sub

    Public Overrides Function Sound() As String
        Sound = "Woof"
    End Function
End Class

Sub Main()
    Dim pet As Animal
    Set pet = New Dog("Rex")
    Debug.Print pet.Name & " says " & pet.Sound
End Sub
```

```text
Rex says Woof
```

`Class_Initialize` still works. There is no `Class_Terminate`: give the class a method that its owner calls when done.

**What is different in small things:**

- `Debug.Print` does not pad numbers with spaces, and a comma writes a tab.
- `Dim x As New Thing` makes the object at once, not at its first use.
- `Dictionary` is built in. There is no `CreateObject` and no reference to set.
- `Implements` works by names: the class has a public member called `Area`, not `IShape_Area`.
- `Erl` does not exist; `Err.Line` gives the line of an error.
- Numbers are double-precision while a calculation runs, so `32767 + 1` does not overflow. The declared type counts when a value is stored.
- Dates and numbers are read and written one way, whatever the computer's regional settings.

**What is not there:**

| In Visual Basic | In BasicScript |
| --- | --- |
| `Type ... End Type` | A `Class` with public fields. |
| `Open`, `Print #`, `Close`, `Dir`, `Kill` | Objects the host hands the script. The language reaches no file by itself. |
| `GoSub`, `On ... GoTo`, line numbers | A `Sub`, `Select Case`, labels. |
| `Declare` | Nothing: a script calls no DLL. |
| `CreateObject`, `GetObject`, `Shell` | Objects the host hands the script. |
| Control arrays, `Load` and `Unload` | Controls added by code: `Add("Label", "lblNote")`. |
| The `Mid` statement | `Left`, `Mid` and `Right` as functions. |
| Fixed-length strings | `String`. |

`MsgBox` and `InputBox` exist where the host provides them: they are the host's to show.

## If you know VB.NET

The statements are Visual Basic 5's, and that is where VB.NET habits fail.

```vb run
Option Explicit

Class Account
    Private money As Double

    Public Property Get Balance() As Double
        Balance = money
    End Property

    Public Property Let Balance(ByVal value As Double)
        If value < 0 Then Err.Raise 5, , "A balance is not below zero"
        money = value
    End Property
End Class

Function Twice(ByVal n As Long) As Long
    Twice = n * 2                   ' not: Return n * 2
End Function

Sub Main()
    Dim account As Account          ' not: Dim account As New Account() = ...
    Dim total As Long
    Set account = New Account       ' Set, for an object
    account.Balance = 50
    total = total + Twice(4)        ' not: total += Twice(4)

    On Error Resume Next            ' not: Try ... Catch
    account.Balance = -1
    If Err.Number <> 0 Then Debug.Print "Refused: " & Err.Description
    On Error GoTo 0

    Debug.Print account.Balance & " and " & total & ", " & Len("text") & " characters"
End Sub
```

```text
Refused: A balance is not below zero
50 and 8, 4 characters
```

- **Objects are assigned with `Set`.**
- **Arguments are `ByRef` unless you write `ByVal`.**
- **A function returns by assigning to its own name.** There is no `Return`.
- **A variable cannot be given a value on its `Dim` line.**
- **Properties are `Property Get`, `Property Let` and `Property Set` procedures.**
- **Errors are handled with `On Error`**, and raised with `Err.Raise`. There is no `Try`, `Catch` or `Throw`.
- **`Integer` is 16 bits and `Long` is 32**, as in Visual Basic 5.
- **Text and numbers have no methods**: `Len(s)`, `UCase(s)`, `Mid(s, 2)`. There is no `Console`, `Math` or `String` class.
- **Events are connected by name**: a `WithEvents` variable and a procedure `variable_Event`. There is no `Handles` and no `AddHandler`.
- There is no `AndAlso`, `OrElse`, `+=`, `Continue`, generics, overloading, `Shared`, `Imports` or `Structure`. `While` ends with `Wend`.

What works as you expect: `Class`, `Inherits`, `MustInherit`, `MustOverride`, `Overridable`, `Overrides`, `MyBase`, `Me`, `Interface`, `Sub New` with `MyBase.New`, `Protected`, `Event` and `RaiseEvent`, `TypeOf ... Is`, `Optional` parameters with defaults, `ParamArray`, `Enum`.

## When the compiler says no

What is not supported is refused when the file is compiled, with a message that says so and often says what to use:

```vb run
Sub Main()
    Dim count As Long = 5
End Sub
```

```text
Main.bas:2:23: A variable cannot be given a value where it is declared; assign it on its own line
```

The table [Not supported](../reference/language.md#not-supported) lists each of them with its message.

## Samples

- [`language/like-vb`](../../samples/language/like-vb): one small task, a stock list, with the way Visual Basic 5 would write it in a comment above each part.
