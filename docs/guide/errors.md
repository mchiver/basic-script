# Errors

When something goes wrong while a script runs, an error is raised: a number and a description. An error that nothing handles ends the program, and the host is told where. A script that expects trouble handles it with `On Error`.

## An error that nothing handles

```vb run
Option Explicit

Sub Main()
    Dim parts As Variant
    parts = Split("a,b", ",")
    Debug.Print parts(0)
    Debug.Print parts(5)
    Debug.Print "never printed"
End Sub
```

```text
a
Main.bas:7:5: runtime error 9: Subscript out of range
    at Main (Main.bas:7)
```

The last two lines are what the command-line runner says of it: the file, the line and the column, the number and the description, and the procedures that were running. In the Studio the line is marked.

## Handling an error

`On Error GoTo` names a place in the procedure where the program goes on when a line fails. `Err` says what happened.

```vb run
Option Explicit

Function ReadNumber(ByVal text As String) As Double
    On Error GoTo Failed
    ReadNumber = CDbl(text)
    Exit Function                   ' so that a good run does not fall into the handler

Failed:
    Debug.Print "'" & text & "' is no number (error " & Err.Number & ": " & Err.Description & ")"
    ReadNumber = 0
End Function

Sub Main()
    Debug.Print ReadNumber("12.5")
    Debug.Print ReadNumber("twelve")
End Sub
```

```text
12.5
'twelve' is no number (error 13: Type mismatch)
0
```

- **`Err.Number`** and **`Err.Description`** say what the error is. **`Err.Line`** is the line it happened on.
- **`Exit Function`** before the label keeps a run without an error out of the handler.
- A handler belongs to its procedure. An error in a procedure that has none goes to the procedure that called it, and so on up.

## Going on after an error

From a handler, `Resume Next` goes on with the line after the one that failed, and `Resume` tries the same line again.

```vb run
Option Explicit

Sub Main()
    Dim texts As Variant, text As Variant, total As Double, skipped As Long
    texts = Array("10", "x", "2.5", "")

    On Error GoTo Skip
    For Each text In texts
        total = total + CDbl(text)
    Next
    Debug.Print "Total " & total & ", skipped " & skipped
    Exit Sub

Skip:
    skipped = skipped + 1
    Resume Next
End Sub
```

```text
Total 12.5, skipped 2
```

## Looking instead of jumping

`On Error Resume Next` lets every line that fails be passed over. The script then asks `Err.Number` where it matters. `On Error GoTo 0` ends it.

```vb run
Option Explicit

Sub Main()
    Dim ages As New Dictionary, age As Long
    ages.Add "Ann", 34

    On Error Resume Next
    ages.Add "Ann", 35
    If Err.Number <> 0 Then
        Debug.Print "Not added: " & Err.Description
        Err.Clear
    End If
    On Error GoTo 0

    Debug.Print ages("Ann")
End Sub
```

```text
Not added: This key is already associated with an element of this collection
34
```

Keep such a stretch short. Between `On Error Resume Next` and `On Error GoTo 0` every failure is silent, also the ones you did not think of.

## Errors of your own

`Err.Raise` raises an error. Give it a number and a description; whoever called the procedure handles it like any other.

```vb run
Option Explicit

Const NotEnough = 1001 + vbObjectError

Class Account
    Private money As Double

    Public Sub Deposit(ByVal amount As Double)
        money = money + amount
    End Sub

    Public Sub Withdraw(ByVal amount As Double)
        If amount > money Then Err.Raise NotEnough, "Account", "Only " & money & " in the account"
        money = money - amount
    End Sub
End Class

Sub Main()
    Dim account As New Account
    account.Deposit 50

    On Error GoTo Refused
    account.Withdraw 20
    account.Withdraw 80
    Debug.Print "never printed"
    Exit Sub

Refused:
    If Err.Number = NotEnough Then
        Debug.Print "Refused: " & Err.Description & " (raised by " & Err.Source & ")"
    Else
        Err.Raise Err.Number, Err.Source, Err.Description       ' not ours: pass it on
    End If
End Sub
```

```text
Refused: Only 30 in the account (raised by Account)
```

Numbers above `vbObjectError` are free for a program's own errors. [Run-time error numbers](../reference/language.md#run-time-error-numbers) lists the ones the language raises.

## What a script cannot handle

A host may limit how long a script runs. A script that reaches such a limit is ended, with error 1001 or 1002, and `On Error` does not catch it: a script cannot keep itself alive against its host.

## Mistakes found before anything runs

Many mistakes never become run-time errors, because the compiler finds them first: a misspelt variable under `Option Explicit`, a call to a procedure that does not exist, a member a class does not have. All files of a program are compiled before anything runs, and nothing runs while one of them has such a mistake.

## Where to go from here

- [Error handling](../reference/language.md#error-handling) in the reference has every form of `On Error` and `Resume`.
- [`language/careful`](../../samples/language/careful) is a program that expects trouble at every step.
