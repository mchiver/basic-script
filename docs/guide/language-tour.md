# The language in ten minutes

BasicScript is Visual Basic 5 for statements and procedures. If you have written Visual Basic, VBA or VBScript, you can read every line of this page already; [Coming from Visual Basic](from-visual-basic.md) says what differs. If you have not, this page is the language from the top, each piece with a program you can run.

To run one, save it as a `.bas` file and give it to the command-line runner, as [Getting started](getting-started.md) shows, or press F5 on it in the Studio.

## A program

```vb run
Option Explicit

Sub Main()
    Dim name As String
    name = "world"
    Debug.Print "Hello, " & name & "!"
End Sub
```

```text
Hello, world!
```

- **`Sub Main()` ... `End Sub`** is a procedure. Most hosts call `Main` to start a program.
- **`Dim name As String`** declares a variable and says what it holds.
- **`&`** joins text. **`Debug.Print`** writes a line.
- **`Option Explicit`** at the top makes a variable that was never declared a mistake the compiler finds. Write it in every file.
- Capitals do not matter: `NAME`, `Name` and `name` are one variable. A comment starts with `'`.

## Values and variables

```vb run
Option Explicit

Sub Main()
    Dim count As Long, price As Double, label As String
    Dim paid As Boolean, due As Date, anything As Variant

    count = 3
    price = 4.25
    label = "tea"
    paid = True
    due = #2027-03-01#
    anything = count * price

    Debug.Print count & " " & label & " cost " & anything
    Debug.Print "Paid: " & paid & ", due " & Format(due, "d mmmm yyyy")
    Debug.Print TypeName(label) & ", " & TypeName(paid) & ", " & TypeName(due)

    Const Rate = 0.2
    Debug.Print "With tax: " & Format(anything * (1 + Rate), "0.00")
End Sub
```

```text
3 tea cost 12.75
Paid: True, due 1 March 2027
String, Boolean, Date
With tax: 15.30
```

The types you will use: `Long` for whole numbers, `Double` for numbers with a fraction, `String` for text, `Boolean`, `Date`, and `Variant`, which holds anything. A variable declared without `As` is a `Variant`. `Const` names a value that does not change.

## Deciding

```vb run
Option Explicit

Function Describe(ByVal degrees As Double) As String
    If degrees < 0 Then
        Describe = "freezing"
    ElseIf degrees < 15 Then
        Describe = "cool"
    Else
        Describe = "warm"
    End If
End Function

Function Kind(ByVal mark As Variant) As String
    Select Case mark
        Case 1 To 3
            Kind = "low"
        Case 4, 5
            Kind = "middle"
        Case Is > 5
            Kind = "high"
        Case Else
            Kind = "none"
    End Select
End Function

Sub Main()
    Debug.Print Describe(-4) & ", " & Describe(12.5) & ", " & Describe(21)
    Debug.Print Kind(2) & ", " & Kind(5) & ", " & Kind(9) & ", " & Kind(0)
    If 3 > 2 And Not (1 = 2) Then Debug.Print "And, Or and Not join conditions"
End Sub
```

```text
freezing, cool, warm
low, middle, high, none
And, Or and Not join conditions
```

A `Function` gives a value back by assigning to its own name. `=` compares as well as assigns; `<>` is "not equal".

## Repeating

```vb run
Option Explicit

Sub Main()
    Dim i As Long, total As Long, word As Variant, line As String

    For i = 1 To 5
        total = total + i
    Next
    Debug.Print "1 to 5 add up to " & total

    For i = 10 To 0 Step -5
        line = line & i & " "
    Next
    Debug.Print line

    For Each word In Array("one", "two", "three")
        If word = "two" Then Exit For
        Debug.Print word
    Next

    i = 1
    Do While i < 100
        i = i * 2
    Loop
    Debug.Print "The first power of two over 100 is " & i
End Sub
```

```text
1 to 5 add up to 15
10 5 0 
one
The first power of two over 100 is 128
```

`For ... Next` counts, `For Each ... Next` walks a list, and `Do ... Loop` repeats while, or until, something holds: `Do While`, `Do Until`, or the test at the end with `Loop While` and `Loop Until`. `Exit For` and `Exit Do` leave early.

## Procedures

```vb run
Option Explicit

Function Area(ByVal width As Double, Optional ByVal height As Double = 1) As Double
    Area = width * height
End Function

Sub MakeDouble(ByRef number As Long)
    number = number * 2
End Sub

Function Sum(ParamArray numbers() As Variant) As Double
    Dim number As Variant
    For Each number In numbers
        Sum = Sum + number
    Next
End Function

Sub Main()
    Dim n As Long
    Debug.Print Area(3, 4) & " and " & Area(3)
    Debug.Print Area(height:=5, width:=2)

    n = 21
    MakeDouble n
    Debug.Print n

    Debug.Print Sum(1, 2, 3.5)
End Sub
```

```text
12 and 3
10
42
6.5
```

- A **`Sub`** does something; a **`Function`** also gives a value back.
- **`ByVal`** hands a procedure a copy. **`ByRef`** hands it the caller's variable, which it can change. Without either word an argument is `ByRef`, as in Visual Basic.
- **`Optional`** arguments may be left out, and arguments may be given by name with `:=`. **`ParamArray`** takes as many as come.
- A `Sub` is called without brackets: `MakeDouble n`. A `Function` whose value is used has them: `Area(3, 4)`.

## Text

```vb run
Option Explicit

Sub Main()
    Dim text As String, parts As Variant
    text = "  The quick brown fox  "

    Debug.Print "[" & Trim(text) & "]"
    Debug.Print Len(Trim(text)) & " characters"
    Debug.Print UCase(Left(Trim(text), 3)) & " ... " & Right(Trim(text), 3)
    Debug.Print Mid(Trim(text), 5, 5)
    Debug.Print InStr(text, "brown")
    Debug.Print Replace(Trim(text), "quick", "slow")

    parts = Split(Trim(text), " ")
    Debug.Print UBound(parts) + 1 & " words, the last is " & parts(UBound(parts))
    Debug.Print Join(parts, "-")

    Debug.Print "fox" Like "f?x", "fox" Like "[a-c]*"
    Debug.Print Format(1234.5, "#,##0.00") & " and " & Format(0.256, "0.0%")
End Sub
```

```text
[The quick brown fox]
19 characters
THE ... fox
quick
13
The slow brown fox
4 words, the last is fox
The-quick-brown-fox
True	False
1,234.50 and 25.6%
```

Text has no methods: `Len(text)`, not `text.Length`. Positions in text count from 1. [Built-in functions](../reference/language.md#built-in-functions) lists them all, each with an example.

## Lists

```vb run
Option Explicit

Sub Main()
    ' An array: a fixed row of values, counted from 0.
    Dim days(2) As String, i As Long
    days(0) = "Mon": days(1) = "Tue": days(2) = "Wed"
    For i = LBound(days) To UBound(days)
        Debug.Print i & ": " & days(i)
    Next

    ' An array that grows.
    Dim scores() As Long
    ReDim scores(1)
    scores(0) = 70: scores(1) = 85
    ReDim Preserve scores(2)
    scores(2) = 90
    Debug.Print "Scores: " & UBound(scores) + 1

    ' A Collection: a list that grows by itself, counted from 1.
    Dim names As New Collection, name As Variant
    names.Add "Ann"
    names.Add "Bob"
    names.Add "Cy"
    names.Remove 2
    For Each name In names
        Debug.Print name
    Next
    Debug.Print names.Count & " names, the first is " & names(1)

    ' A Dictionary: values found by a key.
    Dim ages As New Dictionary, key As Variant
    ages("Ann") = 34
    ages("Cy") = 41
    If ages.Exists("Ann") Then Debug.Print "Ann is " & ages("Ann")
    For Each key In ages.Keys
        Debug.Print key & ": " & ages(key)
    Next
End Sub
```

```text
0: Mon
1: Tue
2: Wed
Scores: 3
Ann
Cy
2 names, the first is Ann
Ann is 34
Ann: 34
Cy: 41
```

`Dim days(2)` has three places, 0 to 2. A `Collection` and a `Dictionary` are objects: `New` makes one, and a dot reaches what it can do.

## Objects

A class describes a kind of object: what it holds, and what it can do. `New` makes one, and `Set` puts an object into a variable.

```vb run
Option Explicit

Class Counter
    Public Name As String
    Private count As Long

    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub

    Public Sub Add(Optional ByVal howMany As Long = 1)
        count = count + howMany
    End Sub

    Public Property Get Total() As Long
        Total = count
    End Property
End Class

Sub Main()
    Dim visits As Counter
    Set visits = New Counter("visits")
    visits.Add
    visits.Add 4
    Debug.Print visits.Name & ": " & visits.Total
End Sub
```

```text
visits: 5
```

[Classes and objects](classes.md) goes on from here: properties, inheritance, interfaces and events.

## When something goes wrong

```vb run
Option Explicit

Function Share(ByVal total As Double, ByVal people As Long) As Double
    On Error GoTo Failed
    Share = total / people
    Exit Function
Failed:
    Debug.Print "Could not share: " & Err.Description
    Share = 0
End Function

Sub Main()
    Debug.Print Share(90, 4)
    Debug.Print Share(90, 0)
End Sub
```

```text
22.5
Could not share: Division by zero
0
```

An error that nothing handles ends the program, and the host is told the line. `On Error GoTo` sends it to a part of the procedure that deals with it. [Errors](errors.md) has the rest.

## Several files

A program may be several files. What a file declares `Public`, or without a word of access, the other files see: a procedure in one file is called from another by its name. Which files make a program is the host's to say; in the Studio it is the folder.

## Where to go from here

- [The language reference](../reference/language.md) has every statement and function, with examples that are run by the tests.
- [A first form](first-form.md) gives a program a window.
- The samples under [`language/`](../../samples/language) are whole programs, from `hello` to a calculator.
