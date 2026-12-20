# WebStarter BASIC language reference

WebStarter BASIC is the language an application's scripts are written in. It is Visual Basic 5 for statements and procedures, with VB.NET's syntax for classes, inheritance and interfaces, and two blocks of its own, `Page` and `Control`, for building screens.

This reference is for people writing an application. It says what the language has, how it is written, where it differs from the Visual Basic you know, and what a script can see of the application. To start an application of your own, follow [Starting a new application](guide-application.md) first.

## Contents

1. [A five-minute tour](#a-five-minute-tour): a program, a page
2. [Program structure](#program-structure): script files, what they share, `Option` statements, source text
3. [Values and types](#values-and-types): the types, literals, conversions, `Empty` / `Null` / `Nothing`, `Set`
4. [Variables, constants and arrays](#variables-constants-and-arrays): `Dim`, `Static`, `Const`, `Enum`, arrays
5. [Operators](#operators): precedence, arithmetic, text, comparison, `Like`, logical operators, traps
6. [Statements](#statements): `If`, `Select Case`, loops, `With`, `Exit`, `GoTo`, calls, `Debug.Print`
7. [Procedures](#procedures): `Sub` and `Function`, `ByRef` and `ByVal`, `Optional`, `ParamArray`, named arguments
8. [Classes and objects](#classes-and-objects): classes, properties, inheritance, interfaces, events, `Collection`, `Dictionary`
9. [Error handling](#error-handling): `On Error`, `Resume`, `Err`
10. [Pages and controls](#pages-and-controls): `Page` blocks, event procedures, HTML pages, `Control` blocks, [the standard control types](#the-standard-control-types)
11. [What scripts see of the application](#what-scripts-see-of-the-application): `Storage`, `Page`, `Script`, `Setting`, `App`, `MsgBox`, types
12. [Built-in functions](#built-in-functions): text, [`Format`](#format), numbers, conversion, inspection, dates, [constants](#constants)
13. [Differences from Visual Basic](#differences-from-visual-basic): from Visual Basic 5, from VB.NET, [not supported](#not-supported)
14. [Run-time error numbers](#run-time-error-numbers)

## How to read this reference

**Examples with output are tested.** A program shown with a block of output under it is run by the test suite, and the output must match exactly. If a program is shown ending in an error, the last line of the output says so:

```text
Error 11 at line 3: Division by zero
Compile error at line 2: Variable not defined: total
```

The first is a run-time error that nothing handled: its number, the line, and its description. The second is what the compiler reports before anything runs. When a program has several files, the messages name the file.

Programs are run the way the application runs its scripts: the code outside procedures first, then `Sub Main` if there is one. To try one yourself, save it as a `.bas` file and run `node tools/basic.js --call Main file.bas`.

Examples that read the clock were run on Monday 14 December 2026 at 15:30:45.

**Application examples are shown with a session.** Examples that need pages, storage or settings are followed by a session: what a user does, and what the application answers. It reads like Visual Basic's Immediate window:

| Line | Meaning |
|---|---|
| `[open Page.Home]` | The user goes to the page. |
| `[click btnSave]`, `[double-click lstItems]` | The user clicks a control of the page on screen. `cntA.btnUp` is a control inside a control. |
| `[type "Ann" into txtName]`, `[press Enter in txtName]` | The user types into a text box. |
| `[tick chkDone]`, `[untick chkDone]` | The user ticks a check box. |
| `[choose "Milk" in lstItems]` | The user picks an item in a list. |
| `[answer Yes]`, `[answer "Ann"]` | What the user will answer to the next dialog. Without it, the user presses the default button, or accepts the default text. |
| `> statement` | A BASIC statement, run in the application. |
| `? expression` | Prints the value of a BASIC expression. |
| `(MsgBox ...)`, `(InputBox ...)` | A dialog the application showed, its buttons, and the answer it got. |
| `(error page: ...)` | An error nothing handled; the application shows its error page. |
| `(warning: ...)` | A warning in the System view. |
| `(does not start: ...)` | The application refused to start. |
| anything else | A line written with `Debug.Print`. |

Sessions are tested too. Lines before the first action are what the application printed while starting. These examples need the application: `tools/basic.js` cannot run `Page` and `Control` blocks.

**Syntax patterns** use `[ ]` for optional parts and `|` between alternatives.

In tables, an *Example* is an expression and the *Result* is what `Debug.Print` shows for it, or the run-time error it raises.

## A five-minute tour

### A program

```vb run
' Readings.bas
Option Explicit

Const Coldest = 0

Function Average(values) As Double
    Dim v, sum As Double
    For Each v In values
        sum = sum + v
    Next
    Average = sum / (UBound(values) - LBound(values) + 1)
End Function

Function Describe(ByVal degrees As Double) As String
    Select Case degrees
        Case Is < Coldest: Describe = "freezing"
        Case 0 To 15:      Describe = "cool"
        Case Else:         Describe = "warm"
    End Select
End Function

Sub Main()
    Dim readings, i As Long
    readings = Array(12.5, 17, -3, 21.5)
    For i = LBound(readings) To UBound(readings)
        Debug.Print "Reading " & i + 1 & ": " & readings(i) & " is " & Describe(readings(i))
    Next
    Debug.Print "Average: " & Format(Average(readings), "0.0")
End Sub
```
```text
Reading 1: 12.5 is cool
Reading 2: 17 is warm
Reading 3: -3 is freezing
Reading 4: 21.5 is warm
Average: 12.0
```

- `Option Explicit` makes the compiler refuse names that were never declared. Put it at the top of every file.
- `Const` names a value. `Dim` declares variables: `sum As Double` holds numbers; `v` and `readings` have no type, so they are Variants and hold anything.
- A `Function` returns what is assigned to its own name. A `Sub` returns nothing.
- `Sub Main` is called when the application starts, after the code outside procedures has run. Procedures can be used before the line that defines them.
- `Array(...)` makes an array that starts at 0. `For Each` walks an array; its variable must be a Variant.
- `&` joins text and converts numbers on the way. `+` binds tighter than `&`, so `i + 1` needs no parentheses.
- `Debug.Print` writes a line to the System view of the application (`#!/system`) and to the browser console.

### A page

```vb app file=Home.bas
' Home.bas
Option Explicit

Page Home
    Title = "Shopping list"

    TextBox txtItem
        Label = "Item"
    End TextBox
    Button btnAdd
        Caption = "Add"
    End Button
    ListBox lstItems
    End ListBox
    Label lblCount
    End Label

    Private Sub Page_Load()
        Dim item
        lstItems.Clear
        If Storage.Disk1.Exists("list.txt") Then
            For Each item In Split(Storage.Disk1.Read("list.txt"), vbLf)
                lstItems.AddItem item
            Next
        End If
        ShowCount
    End Sub

    Private Sub btnAdd_Click()
        If Trim(txtItem.Text) = "" Then Exit Sub
        lstItems.AddItem Trim(txtItem.Text)
        txtItem.Text = ""
        Storage.Disk1.Write "list.txt", Join(lstItems.List, vbLf)
        ShowCount
    End Sub

    Private Sub ShowCount()
        lblCount.Caption = lstItems.ListCount & " item(s)"
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.lblCount.Caption
0 item(s)
[type "Milk" into txtItem]
[click btnAdd]
[type "Bread" into txtItem]
[click btnAdd]
? Page.Home.lblCount.Caption
2 item(s)
? Replace(Storage.Disk1.Read("list.txt"), vbLf, ", ")
Milk, Bread
```

- A `Page` block declares a page, the controls on it and its code together, as a Visual Basic form does. The page is registered as `Page.Home` and has the address `#!/page/Home`.
- A line `Name = value` directly in the block sets a property when the page is created.
- `TextBox txtItem ... End TextBox` puts a control on the page. Lines inside it set the control's properties.
- Event procedures are found by name: `btnAdd_Click` runs when `btnAdd` is clicked, `Page_Load` each time the page is shown.
- Inside the block the controls are used by name (`txtItem.Text`). From other code they are members of the page: `Page.Home.lblCount`.
- `Storage.Disk1` is a disk the application declares. Reading and writing take time in a browser, but the code reads as ordinary calls: the script waits, the page does not freeze.

The script files of an application live in its folder `scripts/` and are listed in its `app.settings.js`. The application examples in this reference run in this application, each with its own files in place of `Home.bas`:

```js app-definition
WebStarter.app({
  id: 'reference',
  title: 'Reference',
  version: '1.0.0',
  facilities: ['storage', 'page', 'script'],
  plugins: ['storage.memory', 'storage.virtual', 'page.forms', 'page.layout', 'page.grid', 'page.panes', 'page.code', 'page.properties', 'page.html', 'page.settings', 'script.basic'],
  scripts: ['Home.bas'],
  resources: {
    'Storage.Disk1': { plugin: 'Virtual', create: 'Create', args: ['Disk1'] }
  },
  settings: { notesFolder: 'notes', limits: { title: 60 } },
  userSettings: {
    showTips: { default: true, label: 'Show tips' },
    pageSize: { default: 10, label: 'Items per page' },
    sortOrder: { choices: ['A to Z', 'Z to A'], label: 'Order of the list' }
  }
});
```

## Program structure

### Script files are modules

Each file listed under `scripts` in `app.settings.js` is a module. All modules of an application form one program. The files live in the application's folder `scripts/` and end in `.bas` (`.cls` and `.vb` are accepted too, and mean the same).

A module holds, in any order:

- `Option` statements;
- declarations: variables, constants, `Enum`s, procedures, classes, interfaces, `Page` and `Control` blocks;
- statements outside any procedure, called module-level code.

When the application starts:

1. Every file is compiled. If a file has an error, the application does not start, and the errors are shown with file and line.
2. `Page` and `Control` blocks are put in place: each page is created and registered as `Page.<Name>`.
3. The module-level code of each file runs, in the order the files are listed.
4. `Sub Main` is called, if a module has a public one.

Module-level code is a deviation from Visual Basic 5, which allows only declarations there. Use it to set up variables; keep the rest in procedures.

```vb run file=Main.bas
' Main.bas
Option Explicit

Public Visits As Long           ' shared with every module
Private started As Date         ' this module only

started = Now
Debug.Print "Main.bas runs first"

Sub Main()
    CountVisit
    Debug.Print "Sub Main runs last; visits = " & Visits
End Sub
```
```vb run file=Tools.bas
' Tools.bas
Option Explicit

Debug.Print "Tools.bas runs second"

Sub CountVisit()
    Visits = Visits + 1
End Sub
```
```text
Main.bas runs first
Tools.bas runs second
Sub Main runs last; visits = 1
```

### What modules share

| Declared at module level | Without a keyword | Can be marked |
|---|---|---|
| `Sub`, `Function` | public | `Private` |
| `Class`, `Interface`, `Enum`, `Page`, `Control` | public | `Private` |
| Variable (`Dim`) | private to the module | `Public` (or `Global`) instead of `Dim` |
| `Const` | private to the module | `Public Const` |

- Public names are visible in every module, without a prefix. There is no `ModuleName.` qualifier.
- The same public name in two modules is a compile error.
- A private name hides a public name of another module.
- Procedures and classes can be used before the line, or the file, that defines them. Variables get their values when the code that sets them runs, so the order of files matters for module-level code.

A name is looked up in this order: the procedure's local variables and parameters; the class, inside a class; the module; public names of other modules; built-in functions and constants; the names the application provides (`Storage`, `Page`, `Setting`, `App` and so on). So a procedure of your own called `Trim` replaces the built-in one, and a variable called `Page` hides the application's pages. Avoid both.

### Option statements

Each applies to the file it is in.

| Statement | Effect |
|---|---|
| `Option Explicit` | Every name must be declared. An undeclared name is a compile error, reported before anything runs. |
| `Option Base 1` | Arrays declared without a lower bound start at 1 instead of 0. `Option Base 0` is the default. |
| `Option Compare Text` | Text comparisons in the file ignore case: `=`, `<`, `Like`, `InStr`, `Replace` and the other functions with a compare argument. `Option Compare Binary` is the default. |

Without `Option Explicit`, a name that was never declared becomes a Variant variable. If module-level code uses the name, it is a variable of the module, and the module's procedures see it too; if only a procedure uses it, it is local to that procedure. A misspelt variable is then a new, empty variable. A call to a procedure that does not exist is run-time error 35 when the call is reached.

```vb run
Option Explicit

Dim total As Long
totl = total + 1
```
```text
Compile error at line 4: Variable not defined: totl
```

### Source text

- Names and keywords ignore case: `debug.print`, `Debug.Print` and `DEBUG.PRINT` are the same.
- A name starts with a letter, followed by letters, digits and underscores, up to 255 characters.
- One statement per line. A colon separates statements on one line. A line ending in a space and an underscore continues on the next line.
- A comment starts with `'` and runs to the end of the line. `Rem` starts a comment where a statement can start.
- The type characters of old BASIC (`name$`, `count%`, `total&`, `Left$(...)`) are accepted and ignored. `Dim count%` declares a Variant, not an Integer.
- A name followed by a colon at the start of a line is a [label](#goto-and-labels), as in Visual Basic. So `Refresh: Refresh` is the label `Refresh` and one call, not two calls.

```vb run
Dim message
message = "one" & _
          " statement"      ' continued over two lines
Debug.Print message: Debug.Print UCASE(MESSAGE)
```
```text
one statement
ONE STATEMENT
```

### Reserved words

These cannot be used as names of variables, procedures, classes or members:

`AddressOf` `And` `As` `Boolean` `ByRef` `Byte` `ByVal` `Call` `Case` `Class` `Const` `Currency` `Date` `Declare` `Dim` `Do` `Double` `Each` `Else` `ElseIf` `Empty` `End` `Enum` `Eqv` `Erase` `Event` `Exit` `False` `For` `Friend` `Function` `Global` `GoSub` `GoTo` `If` `Imp` `Implements` `In` `Inherits` `Integer` `Interface` `Is` `Let` `Like` `Long` `Loop` `LSet` `Me` `Mod` `MustInherit` `MustOverride` `MyBase` `New` `Next` `Not` `Nothing` `Null` `Object` `On` `Option` `Optional` `Or` `Overridable` `Overrides` `ParamArray` `Preserve` `Private` `Property` `Protected` `Public` `RaiseEvent` `ReDim` `Rem` `Resume` `Return` `RSet` `Select` `Set` `Single` `Static` `Step` `Stop` `String` `Sub` `Then` `To` `True` `Type` `TypeOf` `Until` `Variant` `Wend` `While` `With` `WithEvents` `Xor`

`Page` and `Control` are not reserved. They start a block only in the form `Page Name` or `Control Name` alone on a line outside procedures.

The names of built-in functions and constants are not reserved either, but a declaration of your own with such a name replaces the built-in one in its scope.

## Values and types

### The types

| Type | Holds | Starts as | When a value is assigned |
|---|---|---|---|
| `Byte` | whole numbers 0 to 255 | 0 | rounded to a whole number; outside the range is error 6 |
| `Integer` | whole numbers -32768 to 32767 | 0 | rounded; outside the range is error 6 |
| `Long` | whole numbers -2147483648 to 2147483647 | 0 | rounded; outside the range is error 6 |
| `Single` | numbers, 7 significant digits | 0 | rounded to 7 significant decimal digits |
| `Double` | numbers, about 15 significant digits | 0 | kept as it is |
| `Currency` | numbers with 4 decimals | 0 | rounded to 4 decimals |
| `Boolean` | `True` or `False` | `False` | zero becomes `False`, any other number `True` |
| `String` | text of any length | `""` | converted to text as `CStr` does |
| `Date` | a date and time of day | 30 December 1899, midnight | converted as `CDate` does |
| `Object` | a reference to any object, or `Nothing` | `Nothing` | must be an object, assigned with `Set` |
| `Variant`, or no type | any of the above, an array, `Empty` or `Null` | `Empty` | kept as it is |
| a class, interface or control type | a reference to an object of that kind, or `Nothing` | `Nothing` | must be such an object, assigned with `Set` |
| an `Enum` | a `Long` | 0 | as `Long` |

Rounding to a whole number, here and everywhere else except `Format`, goes to the nearest; a value exactly half way goes to the even neighbour: 2.5 becomes 2 and 3.5 becomes 4.

A value that cannot be converted to the type of the variable is error 13 (Type mismatch).

```vb run
Dim count As Integer, price As Currency, name As String, done As Boolean
count = 2.5
price = 1.23456
name = 42
done = 7
Debug.Print count; " "; price; " "; name & "!"; " "; done
count = "12"            ' text that is a number converts
Debug.Print count + 1
count = 40000           ' too big for an Integer
```
```text
2 1.2346 42! True
13
Error 6 at line 9: Overflow
```

**Numbers are not tracked by type while a calculation runs.** All arithmetic is done in double precision; the declared type only applies when a value is stored in a variable. This differs from Visual Basic in three ways you can observe:

- `32767 + 1` is 32768, not an overflow. The overflow happens only if the result is assigned to an `Integer`.
- `TypeName` and `VarType` of a number look at the value, not at where it came from: a whole number in Integer range is `Integer`, a larger whole number in Long range is `Long`, anything else is `Double`. They never answer `Byte`, `Single` or `Currency`.
- `Single` keeps 7 decimal digits rather than binary single precision, and `Currency` is a rounded double rather than an exact decimal.

| Example | Result |
|---|---|
| `32767 + 1` | `32768` |
| `TypeName(5)` | `Integer` |
| `TypeName(CLng(5))` | `Integer` |
| `TypeName(70000)` | `Long` |
| `TypeName(2.5)` | `Double` |
| `TypeName(CCur(2.5))` | `Double` |
| `CSng(1 / 3)` | `0.3333333` |
| `CSng(123456789)` | `123456800` |

### Literals

| Kind | Written | Notes |
|---|---|---|
| Number | `123` `1.5` `.5` `1E3` `1.5E-3` | |
| Hexadecimal, octal | `&HFF` `&O17` | `&H8000` to `&HFFFF` are negative, as 16-bit values are in Visual Basic; add a trailing `&` for the positive value |
| Text | `"text"` | a quotation mark inside is written twice: `"say ""hi"""` |
| Date | `#2026-12-14#` `#12/14/2026#` `#12/14/2026 3:30:00 PM#` `#15:30#` | month first, or year-month-day; never day first |
| Boolean | `True` `False` | |
| Other | `Nothing` `Empty` `Null` | |

| Example | Result |
|---|---|
| `&HFF` | `255` |
| `&O17` | `15` |
| `&HFFFF` | `-1` |
| `&HFFFF&` | `65535` |
| `1.5E-3` | `0.0015` |
| `"say ""hi"""` | `say "hi"` |
| `#2026-12-14#` | `12/14/2026` |
| `#December 14, 2026 3:30 PM#` | `12/14/2026 3:30:00 PM` |
| `#15:30#` | `3:30:00 PM` |

### How values convert

Conversions happen by themselves when a value is assigned to a typed variable, passed to a typed parameter, or used by an operator. The functions `CStr`, `CLng`, `CDbl`, `CDate`, `CBool` and the others do the same on request.

**Text to number.** The text may have spaces around it, a sign, digits with a decimal point, an exponent, or be an `&H` or `&O` number. Anything else, the empty string included, is error 13. There are no thousands separators or currency signs. (`Val` is the forgiving alternative: it reads as much as looks like a number and never fails.)

| Example | Result |
|---|---|
| `CDbl(" 42 ")` | `42` |
| `CDbl("-.5e1")` | `-5` |
| `CLng("&H10")` | `16` |
| `CLng("12.5")` | `12` |
| `CDbl("")` | error 13 |
| `CDbl("1,000")` | error 13 |
| `CDbl("12 apples")` | error 13 |
| `Val("12 apples")` | `12` |

**Number to text.** Whole numbers are written in full up to 15 digits. Other numbers are written with up to 15 significant digits and no trailing zeros. Very large and very small numbers use the form `1E+20`.

| Example | Result |
|---|---|
| `CStr(0.5)` | `0.5` |
| `CStr(100000)` | `100000` |
| `0.1 + 0.2` | `0.3` |
| `1 / 3` | `0.333333333333333` |
| `123456789012345` | `123456789012345` |
| `1234567890123456` | `1.23456789012346E+15` |
| `1E+20` | `1E+20` |
| `0.00001` | `0.00001` |
| `0.000001` | `1E-06` |

**Booleans.** `True` is -1 as a number and `False` is 0. As text they are `True` and `False`. Text converts to Boolean if it is `"True"`, `"False"` (in any case) or a number.

| Example | Result |
|---|---|
| `True + 0` | `-1` |
| `CInt(False)` | `0` |
| `CBool(2)` | `True` |
| `CBool("false")` | `False` |
| `CBool("0")` | `False` |
| `CBool("yes")` | error 13 |
| `"It is " & True` | `It is True` |

**Dates.** A date is held as a number of days since 30 December 1899, with the time of day as the fraction, in local time. A date plus a number is a date; a date minus a date is a number of days.

A date is shown as `m/d/yyyy`, followed by `h:mm:ss AM` or `PM` when the time is not midnight. When the date part is zero only the time is shown. Use `Format` for any other layout.

Text converts to a date when it is written month first (`12/14/2026`), year first (`2026-12-14`, also with `T` before the time) or with a month name, optionally with a time. A two-digit year from 00 to 29 means 20xx, from 30 to 99 means 19xx. Day-first dates such as `14/12/2026` are not accepted. Dates run from the year 100 to 9999.

| Example | Result |
|---|---|
| `#2026-12-14# + 1` | `12/15/2026` |
| `#2026-12-14# + 0.5` | `12/14/2026 12:00:00 PM` |
| `#2026-12-25# - #2026-12-14#` | `11` |
| `CDate("2026-12-14 08:05")` | `12/14/2026 8:05:00 AM` |
| `CDate("14 Dec 2026")` | `12/14/2026` |
| `CDate("1/2/29")` | `1/2/2029` |
| `CDate("1/2/30")` | `1/2/1930` |
| `CDate("14/12/2026")` | error 13 |
| `CDbl(#1/1/1900#)` | `2` |
| `CDate(0.75)` | `6:00:00 PM` |
| `Format(#2026-12-14#, "d mmmm yyyy")` | `14 December 2026` |

### Empty, Null and Nothing

- **`Empty`** is what a Variant holds before anything is assigned to it. It acts as 0 where a number is needed and as `""` where text is needed. Test for it with `IsEmpty`.
- **`Null`** means "no valid value". It passes through arithmetic and comparisons: anything plus `Null` is `Null`, and `Null = Null` is `Null`, not `True`. A `Null` condition counts as false. `&` treats `Null` as `""`. Assigning `Null` to a typed variable, or passing it to a built-in function that needs a value, is error 94 (Invalid use of Null). Test for it with `IsNull`.
- **`Nothing`** is the object reference that refers to no object. Test for it with `Is Nothing`.

```vb run
Dim v, answer
Debug.Print IsEmpty(v); " "; v + 1; " ["; v & ""; "]"
answer = Null
Debug.Print IsNull(answer + 1); " "; IsNull(answer = Null); " ["; answer & ""; "]"
If answer = Null Then Debug.Print "equal" Else Debug.Print "not equal, not even to itself"
Dim n As Long
n = answer
```
```text
True 1 []
True True []
not equal, not even to itself
Error 94 at line 7: Invalid use of Null
```

Differs from Visual Basic: `Len(Null)`, `UCase(Null)` and the like are error 94 here; Visual Basic returns `Null`. The exceptions are listed with the [built-in functions](#built-in-functions).

### Object references and Set

Variables that hold objects are assigned with `Set`. Two variables can refer to the same object; `Is` tells whether they do.

```vb run
Dim a As Collection, b As Object
Set a = New Collection
Set b = a                   ' the same object, not a copy
b.Add "one"
Debug.Print a.Count; " "; a Is b; " "; TypeName(b)
Set b = Nothing
Debug.Print b Is Nothing; " "; a Is Nothing
Debug.Print b.Count         ' b refers to no object
```
```text
1 True Collection
True False
Error 91 at line 8: Object variable not set
```

| Mistake | Error |
|---|---|
| `a = New Collection` (object without `Set`) | 13 Type mismatch |
| `Set v = 5` (`Set` with something that is not an object) | 424 Object required |
| `Set n = ...` where `n` is declared `As Long`, `As String` and so on | compile error |
| using a member of `Nothing` | 91 Object variable not set |
| using a member of a number or a text | 424 Object required |
| using an object where a plain value is needed (`Debug.Print a`) | 438 Object doesn't support this property or method |

## Variables, constants and arrays

### Dim

```vb syntax
Dim name [As Type] [, name [As Type]] ...
Dim name As New ClassName[(arguments)]
```

- Each name needs its own `As`. In `Dim a, b As Long` only `b` is a Long; `a` is a Variant.
- A variable cannot be given a value on the `Dim` line. Assign it on the next line. (`Const` is different, and so is `As New`.)
- A variable declared anywhere in a procedure exists in the whole procedure, from its first line, and keeps its value through loops. There is no block scope.
- Declaring a name twice in one procedure, or twice at module level, is a compile error.
- At module level `Dim` and `Private` mean the same: visible in this file only. `Public` makes the variable visible to every file.
- `Dim x As New Thing` creates the object at once, where the declaration stands. (Visual Basic 5 waits until the variable is first used.)

```vb run
Dim i As Long
For i = 1 To 3
    Dim total As Long       ' one variable, not a fresh one each time round
    total = total + i
Next
Debug.Print total
```
```text
6
```

### Static

A `Static` variable is local to its procedure but keeps its value from one call to the next. Inside a method of a class it is shared by all objects of the class (Visual Basic 5 gives each object its own).

```vb run
Function NextId() As Long
    Static last As Long
    last = last + 1
    NextId = last
End Function

Debug.Print NextId(); NextId(); NextId()
```
```text
123
```

### Const

```vb syntax
[Public | Private] Const name [As Type] = expression [, name [As Type] = expression] ...
```

The value is worked out by the compiler, so the expression may use only literals, other constants, operators and built-in functions whose result depends on nothing but their arguments (not `Now` or `Rnd`). Assigning to a constant is a compile error.

```vb run
Const Title = "Report", Width As Integer = 40
Const Rule = String(Width, "-")           ' built-in functions are allowed
Const Heading = Title & " " & 2026

Debug.Print Heading
Debug.Print Len(Rule)
```
```text
Report 2026
40
```

### Enum

An `Enum` is a set of named `Long` constants. A member without a value is one more than the member before it; the first is 0.

```vb run
Enum Colour
    Red = 1
    Green               ' 2
    Blue = 10
    Violet              ' 11
    Dark = Blue * 2     ' earlier members may be used
End Enum

Dim c As Colour         ' a Long
c = Violet
Debug.Print c; " "; Colour.Green; " "; Dark
c = 99                  ' not checked: any Long fits
```
```text
11 2 20
```

Members are used by their bare name (`Red`) or with the name of the enum (`Colour.Red`). An `Enum` is declared at module level and is public unless marked `Private`.

### Arrays

```vb syntax
Dim name(upper) [As Type]                     ' elements 0 to upper
Dim name(lower To upper [, lower To upper] ...) [As Type]
Dim name() [As Type]                          ' dynamic: sized later with ReDim
ReDim [Preserve] name(bounds)
Erase name
```

- `Dim a(5)` has six elements, 0 to 5. With `Option Base 1` it has five, 1 to 5.
- Bounds in `Dim` must be constants. For a size worked out at run time, declare a dynamic array and use `ReDim`, which takes any expression.
- `ReDim` clears the array. `ReDim Preserve` keeps the contents, and may change only the upper bound of the last dimension.
- `Erase` resets the elements of a fixed array, and releases a dynamic one.
- `LBound(a)` and `UBound(a)` give the bounds; a second argument selects the dimension.
- An index outside the bounds is error 9 (Subscript out of range). So is using a dynamic array before its first `ReDim`.
- `For Each` visits every element; in an array of several dimensions the first index changes fastest.

```vb run
Dim scores(1 To 3) As Long, names() As String, n As Long, s

scores(1) = 70: scores(2) = 85: scores(3) = 90
n = 2
ReDim names(n - 1)              ' 0 to 1
names(0) = "Ann": names(1) = "Bob"
ReDim Preserve names(2)
names(2) = "Cy"

For Each s In names
    Debug.Print s; " ";
Next
Debug.Print
Debug.Print LBound(scores); UBound(scores); UBound(names)
Debug.Print scores(4)
```
```text
Ann Bob Cy 
132
Error 9 at line 15: Subscript out of range
```

**Arrays are values.** Assigning an array to a Variant or to a dynamic array copies it; changing the copy leaves the original alone. Passing an array to a procedure `ByRef` (the default) does not copy. A fixed-size array cannot be assigned to as a whole.

```vb run
Dim original(2) As Long, copy() As Long, v
original(0) = 1
copy = original
v = original
copy(0) = 2
v(0) = 3
Debug.Print original(0); copy(0); v(0)
```
```text
123
```

**Array(...)** makes a Variant array from its arguments. Its lower bound follows `Option Base`. `Split` always returns an array that starts at 0. A Variant can hold an array, and an array of Variants can hold arrays:

```vb run
Dim row, table
row = Array("Ann", 31, #1990-05-17#)
table = Array(Array(1, 2), Array(3, 4))
Debug.Print row(0); " "; TypeName(row(1)); " "; TypeName(row); " "; table(1)(0)
Debug.Print UBound(Array()); " "; IsArray(row); " "; IsArray(row(0))
```
```text
Ann Integer Variant() 3
-1 True False
```

| Example | Result |
|---|---|
| `UBound(Array("a", "b", "c"))` | `2` |
| `LBound(Split("a b c"))` | `0` |
| `TypeName(Array(1, 2))` | `Variant()` |
| `TypeName(Split("a b"))` | `Variant()` |
| `Join(Array(1, 2, 3), "-")` | `1-2-3` |

## Operators

### Precedence

Highest first. Operators on one row are evaluated left to right, `^` included.

| Level | Operators | Meaning |
|---|---|---|
| 1 | `^` | power |
| 2 | `-` `+` (one operand) | negation |
| 3 | `*` `/` | multiply, divide |
| 4 | `\` | whole-number division |
| 5 | `Mod` | remainder |
| 6 | `+` `-` | add, subtract |
| 7 | `&` | join text |
| 8 | `=` `<>` `<` `>` `<=` `>=` `Like` `Is` | compare |
| 9 | `Not` | |
| 10 | `And` | |
| 11 | `Or` | |
| 12 | `Xor` | |
| 13 | `Eqv` | |
| 14 | `Imp` | |

| Example | Result | Because |
|---|---|---|
| `2 + 3 * 4` | `14` | `*` before `+` |
| `-2 ^ 2` | `-4` | `^` before negation: -(2 ^ 2) |
| `2 ^ 3 ^ 2` | `64` | left to right: (2 ^ 3) ^ 2 |
| `8 \ 2 * 2` | `2` | `*` before `\`: 8 \ 4 |
| `10 Mod 3 * 2` | `4` | `*` before `Mod`: 10 Mod 6 |
| `1 + 2 & 3` | `33` | `+` before `&` |
| `"a" & "b" = "ab"` | `True` | `&` before `=` |
| `Not 1 = 2` | `True` | `=` before `Not`: Not (1 = 2) |
| `1 + 1 = 2 And 3 > 2` | `True` | comparisons before `And` |

### Arithmetic

| Operator | Does | Notes |
|---|---|---|
| `+` `-` `*` | add, subtract, multiply | a result too large for a double is error 6 |
| `/` | divide | always gives the exact quotient: `7 / 2` is 3.5 |
| `\` | divide whole numbers | both operands are rounded first; the result is cut towards zero |
| `Mod` | remainder | both operands are rounded first; the result has the sign of the left operand |
| `^` | power | a negative base with a fractional exponent is error 5 |

Dividing by zero with `/`, `\` or `Mod` is error 11.

| Example | Result |
|---|---|
| `7 / 2` | `3.5` |
| `7 \ 2` | `3` |
| `-7 \ 2` | `-3` |
| `7.5 \ 2` | `4` |
| `6.5 \ 2` | `3` |
| `7 Mod 3` | `1` |
| `-7 Mod 3` | `-1` |
| `7.5 Mod 2` | `0` |
| `1 Mod 0.4` | error 11 |
| `2 ^ 0.5` | `1.4142135623731` |
| `2 ^ -1` | `0.5` |
| `(-8) ^ (1 / 3)` | error 5 |
| `1 / 0` | error 11 |

### Text: & and +

`&` converts both sides to text and joins them. Use it for joining.

`+` joins only when both sides are text. With text on one side and a number on the other it adds, and the text must be a number.

| Example | Result |
|---|---|
| `"Total: " & 5` | `Total: 5` |
| `1 & 2` | `12` |
| `"1" + "2"` | `12` |
| `"1" + 2` | `3` |
| `"a" + 1` | error 13 |
| `"a" & Null & "b"` | `ab` |

A `&` written directly after a name, with something other than an operand after it, is taken as a type character. Put spaces around `&` and the question never arises.

### Comparison

`=` `<>` `<` `>` `<=` `>=` give `True` or `False` (or `Null` if either side is `Null`).

- **Two texts** are compared character by character. Capitals and small letters differ, and all capitals come before all small letters, unless the file says `Option Compare Text`.
- **A text and a number, date or Boolean**: the text is first converted to the kind of value it faces, and the two are then compared as numbers. Text that does not convert is error 13. (Visual Basic's rules for this case are more involved.)
- `Empty` compares as 0 or as `""`.

| Example | Result | Because |
|---|---|---|
| `"abc" = "ABC"` | `False` | case matters |
| `"Z" < "a"` | `True` | capitals come first |
| `"10" < "9"` | `True` | two texts: character by character |
| `"10" < 9` | `False` | the text is converted to a number |
| `"x" = 1` | error 13 | `"x"` is not a number |
| `#2026-01-01# = "1/1/2026"` | `True` | the text is converted to a date |
| `"True" = True` | `True` | the text is converted to a Boolean |
| `1 = True` | `False` | `True` is -1 |
| `0.1 + 0.2 = 0.3` | `False` | doubles are not exact, although both print as 0.3 |
| `1 < 2 < 3` | `True` | `(1 < 2) < 3` is `True < 3`, that is -1 < 3 |
| `3 > 2 > 1` | `False` | `True > 1`, that is -1 > 1 |

### Like

`text Like pattern` is `True` when the whole text fits the pattern. It follows `Option Compare`.

| In the pattern | Matches |
|---|---|
| `?` | any one character |
| `*` | any run of characters, also none |
| `#` | one digit |
| `[abc]` `[a-z]` | one of the characters listed, or in the range |
| `[!abc]` | one character that is not listed |
| `[*]` `[?]` `[#]` `[[]` | that character itself |

| Example | Result |
|---|---|
| `"File12.txt" Like "File##.*"` | `True` |
| `"abc" Like "a?c"` | `True` |
| `"abc" Like "a"` | `False` |
| `"b" Like "[a-c]"` | `True` |
| `"d" Like "[!a-c]"` | `True` |
| `"a*c" Like "a[*]c"` | `True` |
| `"ABC" Like "a*"` | `False` |

### Is and TypeOf

`a Is b` is `True` when both refer to the same object. `a Is Nothing` tests for no object. Both sides must be object references.

`TypeOf a Is Name` is `True` when the object is an instance of that class, of a class derived from it, of a class that implements that interface, or of that control type or facility. `TypeOf Nothing Is Name` is error 91.

### Logical operators

`Not`, `And`, `Or`, `Xor`, `Eqv` and `Imp` give a Boolean when every operand is a Boolean. With numbers they work bit by bit on the operands rounded to whole numbers.

**Both sides are always evaluated.** There is no short-circuit, and no `AndAlso` or `OrElse`. A test that must come first goes in its own `If`.

| Example | Result |
|---|---|
| `True And False` | `False` |
| `True Xor True` | `False` |
| `Not True` | `False` |
| `Not 5` | `-6` |
| `6 And 3` | `2` |
| `6 Or 3` | `7` |
| `6 Xor 3` | `5` |
| `True And 5` | `5` |
| `1 Or 2 = 2` | `-1` |

```vb run
Dim list As Collection           ' Nothing so far

Function Safe() As Boolean
    If list Is Nothing Then Exit Function
    Safe = list.Count > 0
End Function

Debug.Print Safe()
If Not list Is Nothing And list.Count > 0 Then Debug.Print "has items"
```
```text
False
Error 91 at line 9: Object variable not set
```

The last line fails because `list.Count` is evaluated although the first test is already `False`.

### Traps

- `Not x = y` means `Not (x = y)`. That is usually what you want, but `Not a And b` is `(Not a) And b`.
- `Not` of a number is not a truth test: `Not 5` is -6, which counts as true in an `If`. Compare first: `If Not (n <> 0) Then`, or simply `If n = 0 Then`.
- `If a And b Then` with two numbers is a bit test: `4 And 2` is 0, so the condition is false although both numbers are "true". Write `If a <> 0 And b <> 0 Then`.
- `=` is both assignment and comparison. `a = b = c` as a statement assigns to `a` the result of comparing `b` with `c`.
- `+` with a text and a number adds. Use `&` to join.
- `/` never truncates; `\` rounds its operands before dividing, so `7.5 \ 2` is 4.

## Statements

### Assignment

```vb syntax
[Let] target = expression
Set target = objectExpression
```

The target is a variable, an array element, a property or field of an object (`page.Title = "x"`), or an element of an object's default member (`dict("key") = 1`). `Let` is optional and rarely written. Objects are assigned with `Set`; see [Object references and Set](#object-references-and-set).

### If

```vb syntax
If condition Then
    statements
[ElseIf condition Then
    statements] ...
[Else
    statements]
End If

If condition Then statement [: statement] ... [Else statement [: statement] ...]
```

The second form is the single-line `If`: everything after `Then` up to `Else` or the end of the line belongs to it, colons included, and there is no `End If`.

A condition is true when it is a non-zero number (so `True`, which is -1). `Null` counts as false. Text that is not a number is error 13.

```vb run
Dim n
n = 2
If n = 1 Then
    Debug.Print "one"
ElseIf n = 2 Then
    Debug.Print "two"
Else
    Debug.Print "many"
End If

If n = 2 Then Debug.Print "a": Debug.Print "b"
If n = 3 Then Debug.Print "c": Debug.Print "d"          ' prints nothing: both belong to the If
If n = 3 Then Debug.Print "e" Else Debug.Print "f": Debug.Print "g"
```
```text
two
a
b
f
g
```

### Select Case

```vb syntax
Select Case expression
    Case value [, value] ...
        statements
    [Case Else
        statements]
End Select
```

Each `value` is an expression, a range `low To high`, or a comparison `Is < expression` (with any comparison operator). The expression after `Select Case` is evaluated once. The first `Case` that matches runs, and only that one; there is no fall-through. If nothing matches and there is no `Case Else`, nothing runs.

```vb run
Function Size(ByVal n As Long) As String
    Select Case n
        Case 1, 2, 3
            Size = "small"
        Case 4 To 6, 10
            Size = "medium, or ten"
        Case Is > 6
            Size = "large"
        Case Else
            Size = "none"
    End Select
End Function

Debug.Print Size(2); " / "; Size(10); " / "; Size(7); " / "; Size(0)

Select Case "pear"
    Case "apple", "pear": Debug.Print "fruit"
    Case "a" To "m":      Debug.Print "first half"
    Case Else:            Debug.Print "something else"
End Select
```
```text
small / medium, or ten / large / none
fruit
```

### For ... Next

```vb syntax
For counter = first To last [Step amount]
    statements
Next [counter]
```

- `last` and `amount` are evaluated once, before the first round. Changing them inside the loop does not change the loop.
- If `first` is already past `last`, the body does not run.
- After a loop that ran to the end, the counter is one step past `last`. A typed counter must be able to hold that value: `For i = 1 To 32767` with an `Integer` counter ends in error 6.
- `Exit For` leaves the loop at once.
- Write each `Next` on its own; `Next i, j` is not supported.

```vb run
Dim i, last
last = 3
For i = 1 To last
    last = 10                ' too late: the loop runs to 3
    Debug.Print i;
Next
Debug.Print " then "; i

For i = 10 To 1 Step -4
    Debug.Print i;
Next
Debug.Print " then "; i

For i = 1 To 0
    Debug.Print "never"
Next
```
```text
123 then 4
1062 then -2
```

### For Each ... Next

```vb syntax
For Each element In group
    statements
Next [element]
```

`group` is an array, a `Collection` (its items), a `Dictionary` (its keys), or an object of the application that can be walked, such as the list a storage returns or `Page.Home.Controls`. The variable must be a Variant or declared `As Object`; any other type is a compile error.

The variable receives a copy of each element. Assigning to it does not change the array.

```vb run
Dim prices, p, d As New Dictionary, key
prices = Array(10, 20, 30)
For Each p In prices
    p = p * 2                ' changes p only
Next
Debug.Print prices(0); " "; p

d("one") = 1: d("two") = 2
For Each key In d
    Debug.Print key; "="; d(key); " ";
    If key = "one" Then Exit For
Next
Debug.Print
```
```text
10 60
one=1 
```

Not supported: `For Each` over an object of a class you wrote. Give the class a method that returns a `Collection` or an array, and walk that.

### Do ... Loop and While ... Wend

```vb syntax
Do [While condition | Until condition]
    statements
Loop

Do
    statements
Loop [While condition | Until condition]

While condition
    statements
Wend
```

A test after `Do` is made before each round; a test after `Loop` is made after each round, so the body runs at least once. `Do ... Loop` without a test runs until `Exit Do`. `While ... Wend` is the same as `Do While ... Loop` but has no `Exit`.

```vb run
Dim n
Do While n < 3
    n = n + 1
Loop
Do
    n = n + 10
Loop Until n > 20
Do
    n = n + 1
    If n Mod 5 = 0 Then Exit Do
Loop
Debug.Print n
```
```text
25
```

A long loop does not freeze the page: the engine gives the browser a turn every few milliseconds. `DoEvents` is accepted and gives it a turn at once.

### Exit

| Statement | Leaves |
|---|---|
| `Exit For` | the innermost `For` or `For Each` |
| `Exit Do` | the innermost `Do` loop |
| `Exit Sub`, `Exit Function`, `Exit Property` | the procedure; a function returns what has been assigned to its name so far |

Using one outside the block it belongs to is a compile error.

### With

`With object ... End With` lets you write `.Member` for members of that object. The object expression is evaluated once. `With` blocks nest; a `.Member` belongs to the innermost one.

```vb run
Dim people As New Collection
With people
    .Add "Ann"
    .Add "Bob"
    Debug.Print .Count; " "; .Item(1)
End With
```
```text
2 Ann
```

### GoTo and labels

A label is a name followed by a colon at the start of a line. `GoTo label` jumps to a label in the same procedure (or, in module-level code, in the module-level code of the same file). A `GoTo` to a label that is not there is a compile error; so is a label defined twice in one procedure.

Labels are mostly used as the target of [`On Error GoTo`](#error-handling).

```vb run
Dim tries
Again:
tries = tries + 1
If tries < 3 Then GoTo Again
Debug.Print tries
```
```text
3
```

Because a name with a colon at the start of a line is always a label, `Refresh: Refresh` is one label and one call. Line numbers, `GoSub`, `Return` and `On x GoTo` are not supported.

### Calling procedures

```vb syntax
name [argument [, argument] ...]
Call name[(argument [, argument] ...)]
result = name(argument [, argument] ...)
object.method [argument [, argument] ...]
```

A call that is a statement takes its arguments **without** parentheses, or uses `Call` with parentheses. A call inside an expression always uses parentheses. A function may be called as a statement; its result is dropped. Details, and the trap with parentheses, are under [Procedures](#procedures).

### Debug.Print

```vb syntax
Debug.Print [item [; | , item] ...] [; | ,]
```

Writes a line of output. In the application the line goes to the System view (`#!/system`), which keeps the latest 500 lines, and to the browser console.

- Items separated by `;` are written with nothing between them. Items separated by `,` are written with a tab between them.
- A `;` or `,` at the end keeps the line open: the next `Debug.Print` continues it.
- Each item is converted as by `CStr`. `Null` prints as `Null`, `Empty` as nothing.
- `Debug.Print` alone writes an empty line.

Differs from Visual Basic: numbers are not padded with spaces (`Debug.Print 1; 2` writes `12`), and `,` writes a tab rather than moving to a 14-column print zone. `Debug` has no other member; plain `Print` and `?` are not statements.

```vb run
Debug.Print "a"; "b"; 1; 2
Debug.Print "x = "; 1.50; ", done = "; True; ", on "; #2026-12-14#
Debug.Print "one ";
Debug.Print "line"
Debug.Print
Debug.Print "["; Null; "]["; Empty; "]"
```
```text
ab12
x = 1.5, done = True, on 12/14/2026
one line

[Null][]
```

### End

`End` on its own stops all script code that is under way: the procedure that is running, whatever called it, other procedures that are waiting (for a dialog, say), and module-level code that has not run yet. The pages stay on screen, and later events run their procedures as usual. It is seldom needed in an application.

```vb run
Sub Check(ByVal ok As Boolean)
    If Not ok Then
        Debug.Print "stopping"
        End
    End If
End Sub

Check True
Check False
Debug.Print "not reached"
```
```text
stopping
```

## Procedures

### Sub and Function

```vb syntax
[Public | Private] Sub name[(parameters)]
    statements
End Sub

[Public | Private] Function name[(parameters)] [As Type]
    statements
End Function
```

- A `Function` returns the value last assigned to its own name. Inside the function the bare name is that return variable and can be read as well as assigned. The name followed by parentheses is a call of the function itself.
- A function that never assigns a result returns the default of its type: `Empty` without a type, 0 for numbers, `""` for `String`.
- With `As Type`, the value is converted when it is assigned, as for a variable of that type.
- Procedures may call themselves. Calls nested about 500 deep are error 28 (Out of stack space).
- There is no `Return` statement. Use `Exit Function` or `Exit Sub` to leave early.
- A function cannot be declared to return a typed array (`As Long()`). Leave the type out: a Variant can hold an array.

```vb run
Function Countdown(ByVal n As Long) As String
    If n = 0 Then
        Countdown = "go"
        Exit Function
    End If
    Countdown = n & " "                         ' assign ...
    Countdown = Countdown & Countdown(n - 1)    ' ... read, and call itself
End Function

Function Halves(ByVal n As Long)                ' returns an array in a Variant
    Halves = Array(n \ 2, n - n \ 2)
End Function

Debug.Print Countdown(3)
Debug.Print Halves(7)(0); " and "; Halves(7)(1)
```
```text
3 2 1 go
3 and 4
```

### Calling: with or without parentheses

| Form | Example |
|---|---|
| Statement, no parentheses | `Save "a.txt", text` |
| Statement with `Call` | `Call Save("a.txt", text)` |
| In an expression | `ok = Save("a.txt", text)` |

**Parentheses around a single argument of a statement call are not part of the call.** They belong to the argument, turn it into an expression, and so pass it by value:

```vb run
Sub Increase(n)
    n = n + 1
End Sub

Dim count As Long
Increase count
Debug.Print count          ' changed
Increase (count)
Debug.Print count          ' not changed: (count) is an expression
Call Increase(count)
Debug.Print count          ' changed
```
```text
1
1
2
```

Where Visual Basic would insist on `Call`, `Save("a.txt", text)` as a statement is accepted and means the same as `Save "a.txt", text`.

To index the result of a function that takes no arguments, write the empty parentheses first: `Names()(0)`. `Names(0)` passes 0 as an argument, which is error 450.

### Parameters

```vb syntax
[Optional] [ByVal | ByRef] name[()] [As Type] [= default]
ParamArray name()
```

**`ByRef` is the default**, as in Visual Basic 5 (and unlike VB.NET). A `ByRef` parameter is the caller's variable under another name: assigning to it changes the caller's variable. A `ByVal` parameter is a copy.

What a `ByRef` parameter is bound to depends on the argument:

| Argument | The parameter is |
|---|---|
| a variable, or an array element | the caller's variable or element itself |
| a literal, an expression, a variable in its own parentheses | a temporary copy |
| a property or field of an object (`box.Value`) | a temporary copy; the object is not changed |
| a variable whose declared type differs from the parameter's declared type | a converted copy; nothing is written back |

The last row differs from Visual Basic, which refuses such a call at compile time. A parameter with no type (or `As Variant`) binds to a variable of any type; what is assigned through it is converted to the type of that variable.

```vb run
Sub AddOne(n)                   ' ByRef, no type
    n = n + 1
End Sub

Sub AddOneLong(n As Long)       ' ByRef, typed
    n = n + 1
End Sub

Sub AddOneCopy(ByVal n)
    n = n + 1
End Sub

Dim whole As Long, small As Integer, list(2) As Long
AddOne whole:       Debug.Print whole;          ' the variable itself
AddOne list(1):     Debug.Print list(1);        ' an array element too
AddOne small:       Debug.Print small;          ' untyped parameter: any variable
AddOneLong small:   Debug.Print small;          ' Integer to a Long parameter: a copy
AddOneCopy whole:   Debug.Print whole;          ' ByVal: a copy
AddOne whole + 0:   Debug.Print whole           ' an expression: a copy
```
```text
111111
```

Arguments are converted to the declared type of the parameter. An argument that does not convert is error 13 at the call.

**Arrays** are passed by naming them. The parameter is written `name()` or left untyped. Passed `ByRef`, the procedure works on the caller's array and may `ReDim` a dynamic one.

```vb run
Sub Fill(items(), ByVal count As Long)
    Dim i As Long
    ReDim items(1 To count)
    For i = 1 To count
        items(i) = i * i
    Next
End Sub

Dim squares()
Fill squares, 4
Debug.Print UBound(squares); " "; squares(4)
```
```text
4 16
```

### Optional parameters

An `Optional` parameter may be left out of a call. It then has its default value, or, without one, the default of its type. Every parameter after an optional one must be optional too.

`IsMissing(p)` is `True` only for an optional parameter that has no type and no default, and was left out.

```vb run
Function Describe(ByVal name As String, Optional ByVal age As Long, Optional ByVal city As String = "nowhere", Optional nick)
    Describe = name & ", " & age & ", " & city
    If Not IsMissing(nick) Then Describe = Describe & ", known as " & nick
End Function

Debug.Print Describe("Ann")
Debug.Print Describe("Bob", 40)
Debug.Print Describe("Cy", , "Oslo")            ' skip one with an empty place
Debug.Print Describe("Di", 25, "Rome", "D")
```
```text
Ann, 0, nowhere
Bob, 40, nowhere
Cy, 0, Oslo
Di, 25, Rome, known as D
```

### ParamArray

A final `ParamArray name()` collects any number of extra arguments into a Variant array that starts at 0, whatever `Option Base` says. With no extra arguments the array is empty, and its `UBound` is -1. The elements are copies.

```vb run
Function Total(ByVal label As String, ParamArray amounts())
    Dim a, sum As Double
    For Each a In amounts
        sum = sum + a
    Next
    Total = label & ": " & sum & " (" & UBound(amounts) + 1 & " items)"
End Function

Debug.Print Total("Sum", 1, 2, 3.5)
Debug.Print Total("Nothing")
```
```text
Sum: 6.5 (3 items)
Nothing: 0 (0 items)
```

### Named arguments

Arguments may be given by parameter name with `:=`, in any order. Positional arguments come first. Named arguments work for procedures and methods written in BASIC, and for `MsgBox` and `InputBox`; other built-in functions and objects of the application take positional arguments only.

```vb run
Function Ratio(ByVal part As Double, ByVal whole As Double, Optional ByVal digits As Long = 2)
    Ratio = Round(part / whole, digits)
End Function

Debug.Print Ratio(whole:=3, part:=1)
Debug.Print Ratio(1, 3, digits:=4)
Debug.Print Ratio(1, hole:=3)
```
```text
0.33
0.3333
Error 448 at line 7: Named argument not found
```

### Wrong arguments

| Mistake | Error |
|---|---|
| a required argument left out | 449 Argument not optional |
| too many arguments | 450 Wrong number of arguments |
| a named argument the procedure does not have | 448 Named argument not found |
| an argument that cannot be converted to the parameter's type | 13 Type mismatch |
| a procedure that does not exist | a compile error under `Option Explicit`; otherwise 35 Sub or Function not defined, when the call is reached |

These are run-time errors: they are raised when the call runs, and can be handled with `On Error`.

## Classes and objects

Classes are written as in VB.NET (`Class ... End Class` in any script file, any number per file), with properties written as in Visual Basic 5 (`Property Get`, `Let`, `Set`).

### A class

```vb run
Class Account
    Private mBalance As Currency            ' a field only the class can see
    Public Owner As String                  ' a public field

    Public Sub New(ByVal owner As String, Optional ByVal opening As Currency = 0)
        Me.Owner = owner                    ' Me.Owner is the field; owner is the parameter
        mBalance = opening
    End Sub

    Public Property Get Balance() As Currency
        Balance = mBalance
    End Property

    Public Sub Deposit(ByVal amount As Currency)
        If amount <= 0 Then Err.Raise 5, "Account", "Deposit must be positive"
        mBalance = mBalance + amount
    End Sub

    Public Function Describe() As String
        Describe = Owner & ": " & Format(Balance, "0.00")
    End Function
End Class

Dim a As Account
Set a = New Account("Ann", 10)
a.Deposit 5.5
Debug.Print a.Describe()
Debug.Print TypeName(a); " "; TypeOf a Is Account
```
```text
Ann: 15.50
Account True
```

```vb syntax
[Public | Private] [MustInherit] Class Name
    [Inherits BaseClass]
    [Implements Interface [, Interface] ...]
    declarations
End Class
```

- A class is declared at module level and is visible in every file unless marked `Private`. It can be used before the line that defines it. Classes cannot be nested.
- The body holds declarations only: fields, constants, procedures, properties and events.
- A class name may also be used for a variable: `Dim account As Account` is fine.

### Members

| Member | Written | Default visibility |
|---|---|---|
| Field | `Public`, `Private`, `Protected` or `Dim`, then `name [As Type]`; arrays and `As New` allowed | `Dim` means `Private` |
| Constant | `[Public] Const name = value` | private |
| Method | `Sub` or `Function` | public |
| Property | `Property Get`, `Property Let`, `Property Set` | public |
| Event | `[Public] Event Name[(parameters)]` | always public |

- `Private` members can be used only by code of the same class; `Protected` members also by classes derived from it. `Friend` is accepted and means `Public`.
- Privacy is per class, not per object: a method may use the private members of another object of its own class.
- Inside the class, members are used by their bare name or through `Me.`. A parameter or local variable of the same name hides the member; `Me.name` still reaches it.
- One name is one member: there is no overloading, and `Shared` members do not exist. Put shared values in a module-level variable.

### Properties

A property looks like a field from outside but runs code. It is written as up to three procedures with the same name:

| Procedure | Runs for | Notes |
|---|---|---|
| `Property Get Name([parameters]) [As Type]` | reading `obj.Name` | returns by assigning to its own name, like a function |
| `Property Let Name([parameters,] value)` | `obj.Name = value` | the last parameter receives the value |
| `Property Set Name([parameters,] value)` | `Set obj.Name = object` | for object values |

Each ends with `End Property`; `Exit Property` leaves early. Leave out `Let` and `Set` for a read-only property. VB.NET's `Property ... Get ... End Get` form is not supported.

```vb run
Class Temperature
    Private mCelsius As Double

    Public Property Get Celsius() As Double
        Celsius = mCelsius
    End Property

    Public Property Let Celsius(ByVal value As Double)
        If value < -273.15 Then Err.Raise 5, , "Below absolute zero"
        mCelsius = value
    End Property

    Public Property Get Fahrenheit() As Double      ' read-only
        Fahrenheit = mCelsius * 9 / 5 + 32
    End Property
End Class

Dim t As New Temperature
t.Celsius = 100
Debug.Print t.Celsius; " "; t.Fahrenheit
t.Celsius = -300
```
```text
100 212
Error 5 at line 9: Below absolute zero
```

Assigning to a property that has no `Let` (`t.Fahrenheit = 1`) is a compile error when the variable has the class as its type, and error 438 otherwise.

**Properties with parameters, and the default member.** A property may take parameters: `grid.Cell(1, 2) = "x"`. One property or function of a class may be marked `Default`; then `obj(arguments)` means that member. It must take at least one parameter.

```vb run
Class Grid
    Private cells(1 To 3, 1 To 3) As String

    Public Default Property Get Cell(ByVal row As Long, ByVal col As Long) As String
        Cell = cells(row, col)
    End Property

    Public Property Let Cell(ByVal row As Long, ByVal col As Long, ByVal value As String)
        cells(row, col) = value
    End Property
End Class

Dim g As New Grid
g.Cell(1, 2) = "x"
g(2, 2) = "y"                   ' the default member
Debug.Print g(1, 2) & g.Cell(2, 2)
```
```text
xy
```

The default member is used only with an argument list. An object on its own where a value is needed (`Debug.Print g`, `s = "" & g`) is error 438.

### Creating objects

```vb syntax
Set variable = New ClassName[(arguments)]
Dim variable As New ClassName[(arguments)]
```

When an object is created:

1. its fields get their default values, and fields declared `As New` get their objects;
2. `Sub Class_Initialize()` runs, if the class has one (the Visual Basic 5 way; no parameters);
3. `Sub New(...)` runs with the arguments given (the VB.NET way).

A class needs neither. `Class_Terminate` is a compile error: objects are discarded by the browser at a moment of its choosing, and no code runs then.

`Dim x As New Thing` creates the object where the declaration stands, once. A field declared `As New` gives every object of the class its own.

```vb run
Class Basket
    Private items As New Collection         ' each Basket gets its own Collection
    Public Label As String

    Private Sub Class_Initialize()
        Label = "(no label)"
    End Sub

    Public Sub New(Optional ByVal label As String = "")
        If label <> "" Then Me.Label = label
    End Sub

    Public Sub Add(ByVal thing As String)
        items.Add thing
    End Sub

    Public Function Count() As Long
        Count = items.Count
    End Function
End Class

Dim a As New Basket, b As New Basket("Fruit")
b.Add "apple"
Debug.Print a.Label; " "; a.Count(); " / "; b.Label; " "; b.Count()
```
```text
(no label) 0 / Fruit 1
```

### Typed variables and early binding

A variable declared with a class as its type starts as `Nothing` and accepts objects of that class and of classes derived from it. Anything else is error 13.

Through such a variable, the compiler checks every member you use: a member the class does not have, or one that is not accessible, is a **compile error**. Through a variable declared `As Object`, or a Variant, members are looked up when the statement runs; a missing one is run-time error 438.

```vb run
Class Dog
    Public Sub Bark()
        Debug.Print "Woof"
    End Sub
End Class

Dim typed As Dog, untyped As Object
Set typed = New Dog
Set untyped = typed
untyped.Bark
untyped.Meow            ' found out when this line runs
```
```text
Woof
Error 438 at line 11: Object doesn't support this property or method: Meow
```

```vb run
Class Dog
    Public Sub Bark()
        Debug.Print "Woof"
    End Sub
End Class

Dim typed As Dog
Set typed = New Dog
typed.Bark
typed.Meow              ' found out by the compiler: nothing runs
```
```text
Compile error at line 10: The class 'Dog' has no member 'Meow'
```

| Expression | Gives |
|---|---|
| `TypeName(obj)` | the name of the object's class |
| `TypeOf obj Is Name` | `True` if the object is of that class, a class derived from it, or a class implementing that interface |
| `a Is b` | `True` if both are the same object |
| `obj Is Nothing` | `True` if the variable refers to no object |

### Inheritance

A class may inherit from one other class: `Inherits Base` is the first statement in its body. It then has every field, method, property and event of the base. (Private members of the base exist in the object but cannot be used by the derived class's code.)

**Overriding is explicit**, as in VB.NET:

- the base member says `Overridable`;
- the replacement says `Overrides`, is of the same kind, and has the same number of parameters;
- a derived member with the name of a base member and no `Overrides` is a compile error, and so is `Overrides` of something that is not overridable. Fields cannot be overridden or declared again.

Calls are virtual: a call made through a base-class variable, or from the base class's own code, runs the override of the actual object. `MyBase.Member` calls the base class's version.

A `MustInherit` class cannot be created with `New`. It may declare `MustOverride` members, which are a signature line with no body and no `End`; a class derived from it must override them all, or be `MustInherit` itself.

```vb run
MustInherit Class Shape
    Public Name As String

    Public Sub New(ByVal name As String)
        Me.Name = name
    End Sub

    Public MustOverride Function Area() As Double

    Public Overridable Function Describe() As String
        Describe = Name & " with area " & Format(Area(), "0.00")     ' Area() of the actual object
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

Class Square
    Inherits Shape
    Private side As Double

    Public Sub New(ByVal side As Double)
        MyBase.New "square"
        Me.side = side
    End Sub

    Public Overrides Function Area() As Double
        Area = side * side
    End Function
End Class

Dim shapes As New Collection, s As Shape, item
shapes.Add New Circle(1)
shapes.Add New Square(2)
For Each item In shapes
    Set s = item
    Debug.Print s.Describe(); "  ("; TypeName(s); ", a Shape: "; TypeOf s Is Shape; ")"
Next
```
```text
circle with area 3.14!  (Circle, a Shape: True)
square with area 4.00  (Square, a Shape: True)
```

**Constructors chain.** `MyBase.New arguments`, if present, is the first statement of `Sub New`. Without it, the base's `New` is called first with no arguments; if the base's `New` has required parameters, that is a compile error. The order when an object is created is: field defaults of all classes in the chain; `Class_Initialize` of each class, base first; then the bodies of `Sub New`, base first.

```vb run
Class Base
    Private Sub Class_Initialize()
        Debug.Print "Base initialize"
    End Sub
    Public Sub New(ByVal n As Long)
        Debug.Print "Base New " & n
    End Sub
End Class

Class Derived
    Inherits Base
    Private Sub Class_Initialize()
        Debug.Print "Derived initialize"
    End Sub
    Public Sub New()
        MyBase.New 5
        Debug.Print "Derived New"
    End Sub
End Class

Dim d As New Derived
```
```text
Base initialize
Derived initialize
Base New 5
Derived New
```

A variable of the base type sees only the base's members, even when it holds a derived object. Assign the object to a variable of the derived type, or to one declared `As Object`, to use the rest.

### Interfaces

An interface lists members without code. A class that `Implements` it promises to have them.

```vb run
Interface IPriced
    Function Price() As Currency
    Property Get Label() As String
End Interface

Class Book
    Implements IPriced
    Public Function Price() As Currency
        Price = 12.5
    End Function
    Public Property Get Label() As String
        Label = "Book"
    End Property
    Public Sub Read()
    End Sub
End Class

Class Coffee
    Implements IPriced
    Public Function Price() As Currency
        Price = 3
    End Function
    Public Property Get Label() As String
        Label = "Coffee"
    End Property
End Class

Function Bill(ParamArray things()) As Currency
    Dim thing, p As IPriced
    For Each thing In things
        Set p = thing               ' error 13 unless the object implements IPriced
        Debug.Print p.Label; ": "; p.Price()
        Bill = Bill + p.Price()
    Next
End Function

Dim total As Currency
total = Bill(New Book, New Coffee)
Debug.Print "Total: "; total
Debug.Print TypeOf New Book Is IPriced
```
```text
Book: 12.5
Coffee: 3
Total: 15.5
True
```

- `[Public | Private] Interface Name ... End Interface` holds signature lines only: `Sub`, `Function`, `Property Get`, `Property Let`, `Property Set`, `Event`. An interface may extend others: `Inherits IOne, ITwo` as its first line.
- `Implements IOne, ITwo` comes after `Inherits` and before the other members of the class.
- **A class implements an interface simply by having a public member of the same name and kind, with the same number of parameters, for each member of the interface.** Inherited members count. The compiler checks this and reports each member that is missing or does not match. Visual Basic 5's `IPriced_Price` names and VB.NET's `Implements IPriced.Price` clause are not used.
- A variable `As IPriced` accepts any object whose class implements the interface. Through it only the interface's members can be used (`p.Read` above would be a compile error).
- An interface cannot be created with `New`.

### Events

A class declares the events it can raise with `Event` and raises them with `RaiseEvent`. Code that wants to know declares a variable `WithEvents` and writes procedures named `variable_Event`.

```vb run
Class Downloader
    Public Event Progress(ByVal percent As Long, ByRef cancel As Boolean)
    Public Event Done()

    Public Sub Run()
        Dim p As Long, cancel As Boolean
        For p = 25 To 100 Step 25
            RaiseEvent Progress(p, cancel)
            If cancel Then Exit Sub
        Next
        RaiseEvent Done
    End Sub
End Class

Dim WithEvents loader As Downloader

Sub loader_Progress(ByVal percent As Long, ByRef cancel As Boolean)
    Debug.Print percent & "%"
    If percent >= 50 Then cancel = True         ' the answer goes back to the class
End Sub

Sub loader_Done()
    Debug.Print "done"
End Sub

Set loader = New Downloader                      ' from here on the handlers are attached
loader.Run
Set loader = Nothing                             ' detached
```
```text
25%
50%
```

- `WithEvents` variables are declared at module level or as fields of a class (`Dim`, `Private` or `Public WithEvents name As Type`), not inside a procedure. The type is a class, an interface, a control type or facility, or `Object`.
- Handlers are the procedures named `variable_EventName` in the same module or class. They attach when an object is `Set` into the variable, and detach when the variable is set to another object or to `Nothing`.
- A handler takes as many parameters as the event has.
- Handlers run inside `RaiseEvent`, one after the other, before the statement after `RaiseEvent` runs. A `ByRef` parameter lets a handler pass something back. An error in a handler that the handler does not deal with becomes an error of the `RaiseEvent` statement.
- `RaiseEvent` with nobody listening does nothing. It may be used in the class that declares the event and in classes derived from it.
- A procedure named `variable_Something` where the object has no event `Something` is an ordinary procedure. Because it is usually a misspelt handler, it produces a warning (in the application: in the System view).
- Events of controls and pages need no `WithEvents` inside a `Page` block; see [Event procedures](#event-procedures).
- VB.NET's `Handles`, `AddHandler` and `AddressOf` are not supported.

### Collection

A `Collection` is an ordered list of items, as in Visual Basic. The first item is number 1. Items may be of any kind, objects included.

| Member | Does |
|---|---|
| `Add item [, key] [, before] [, after]` | Adds at the end, or before or after the item given by position or key. A key is text, compared without regard to case. |
| `Item(index)`, `Item(key)` | The item. It is the default member: `c(1)`, `c("key")`. |
| `Count` | The number of items. |
| `Remove index`, `Remove key` | Removes one item. |
| `For Each x In c` | The items in order. |

| Mistake | Error |
|---|---|
| a key that is already used | 457 This key is already associated with an element of this collection |
| a key that is not there | 5 Invalid procedure call or argument |
| a position outside 1 to `Count` | 9 Subscript out of range |
| both `before` and `after` | 5 |

An item cannot be replaced in place (`c(1) = x` is an error): remove it and add the new one. There is no way to ask whether a key exists; use a `Dictionary` for that.

```vb run
Dim c As New Collection, x
c.Add "beta"
c.Add "gamma", "g"
c.Add "alpha", before:=1
c.Add "delta", "D", after:="g"
For Each x In c
    Debug.Print x; " ";
Next
Debug.Print
Debug.Print c.Count; " "; c(2); " "; c("G"); " "; c.Item("d")
c.Remove 1
c.Remove "g"
Debug.Print c.Count; " "; c(1)
Debug.Print c("missing")
```
```text
alpha beta gamma delta 
4 beta gamma delta
2 beta
Error 5 at line 14: Invalid procedure call or argument
```

### Dictionary

A `Dictionary` maps keys to items. It is not part of Visual Basic 5 itself; it follows the Scripting Dictionary that Visual Basic programs commonly use, and is built in.

| Member | Does |
|---|---|
| `Add key, item` | Adds an entry. An existing key is error 457. |
| `Item(key)` | The item; the default member, so `d("k")`. Assigning (`d("k") = v`, `Set d("k") = obj`) adds or replaces. **Reading a key that is not there adds it**, with `Empty` as its item. |
| `Exists(key)` | `True` if the key is there. |
| `Remove key` | Removes an entry. A missing key is error 32811. |
| `RemoveAll` | Empties the dictionary. |
| `Count` | The number of entries. |
| `Keys`, `Items` | Arrays starting at 0, in the order the entries were added. |
| `CompareMode` | `vbBinaryCompare` (the default: keys are case-sensitive) or `vbTextCompare`. Can be set only while the dictionary is empty (error 5 otherwise). |
| `For Each k In d` | The keys, in the order added. |

Keys are text or numbers. The number 1 and the text `"1"` are different keys.

```vb run
Dim stock As New Dictionary, k
stock("apples") = 3
stock("pears") = 0
stock.Add "plums", 12
stock("apples") = stock("apples") + 1

For Each k In stock
    Debug.Print k; "="; stock(k); " ";
Next
Debug.Print
Debug.Print stock.Exists("pears"); " "; stock.Exists("Pears"); " "; stock.Count
Debug.Print IsEmpty(stock("kiwis")); " "; stock.Count          ' reading added "kiwis"
Debug.Print Join(stock.Keys, ",")
stock.Remove "kiwis"
stock.Add "plums", 1
```
```text
apples=4 pears=0 plums=12 
True False 3
True 4
apples,pears,plums,kiwis
Error 457 at line 15: This key is already associated with an element of this collection
```

## Error handling

A run-time error has a number and a description ([the numbers](#run-time-error-numbers)). If nothing handles it, the script stops there. Handling is Visual Basic's `On Error`; there is no `Try ... Catch`.

### On Error GoTo

`On Error GoTo label` names the place in the same procedure where execution continues when an error happens. The code there is the error handler. Put `Exit Sub` or `Exit Function` before the label, so that the normal path does not run into it.

```vb run
Function ReadNumber(ByVal text As String) As Long
    On Error GoTo Failed
    ReadNumber = CLng(text)
    Exit Function
Failed:
    Debug.Print "Error " & Err.Number & " in line " & Err.Line & ": " & Err.Description
    ReadNumber = -1
End Function

Debug.Print ReadNumber("42")
Debug.Print ReadNumber("forty-two")
```
```text
42
Error 13 in line 3: Type mismatch
-1
```

An error that a procedure does not handle ends the procedure and becomes an error of the statement that called it, in the caller. So a handler also catches errors from everything its procedure calls.

### On Error Resume Next

`On Error Resume Next` makes execution continue with the next statement after an error. Test `Err.Number` afterwards where it matters.

```vb run
Sub Risky()
    Debug.Print 1 / 0
End Sub

Sub Main()
    Dim n As Long
    On Error Resume Next
    Risky                               ' fails inside; carries on here
    Debug.Print "After Risky: "; Err.Number; " "; Err.Description
    Err.Clear
    n = CLng("12")
    If Err.Number = 0 Then Debug.Print "Converted: "; n
    On Error GoTo 0                     ' handling off again
    n = CLng("twelve")
    Debug.Print "not reached"
End Sub
```
```text
After Risky: 11 Division by zero
Converted: 12
Error 13 at line 14: Type mismatch
```

When the statement that fails is the first line of a block, "the next statement" is the first statement **inside** the block, as in Visual Basic. A failed `If` condition runs the `Then` part:

```vb run
On Error Resume Next
If CLng("x") > 0 Then
    Debug.Print "This runs, although the condition failed."
End If
Debug.Print Err.Number
```
```text
This runs, although the condition failed.
13
```

Work out the value in a statement of its own, test `Err.Number`, and only then use it in a condition.

### The three statements

| Statement | Effect |
|---|---|
| `On Error GoTo label` | From now on an error in this procedure jumps to `label`. |
| `On Error Resume Next` | From now on an error in this procedure is skipped. |
| `On Error GoTo 0` | From now on errors in this procedure are not handled here. |

Each takes effect when it runs and lasts until the procedure ends or another `On Error` runs. It covers the procedure it is in and, through the rule above, the procedures called from it that have no handling of their own. Module-level code may use them too.

### Leaving a handler: Resume

While a handler runs, the procedure is "handling". A new error then is not caught by the same handler; it passes to the caller. Handling ends with one of these:

| Statement | Continues |
|---|---|
| `Resume` | with the statement that failed, trying it again |
| `Resume Next` | with the statement after the one that failed |
| `Resume label` | at the label |
| `Exit Sub`, `Exit Function`, `Exit Property`, or the end of the procedure | in the caller |

"The statement that failed" is the statement of this procedure, which may be a call to another procedure in which the error happened.

`Resume` when no error is being handled is error 20. That is what happens when `Exit Sub` is forgotten and the normal path runs into the handler.

```vb run
Dim attempts As Long

Function Fetch() As String
    attempts = attempts + 1
    If attempts < 3 Then Err.Raise vbObjectError + 1, "Fetch", "Server busy"
    Fetch = "data"
End Function

Sub Main()
    Dim result As String
    On Error GoTo Failed
    result = Fetch()                    ' Resume comes back to this line
    Debug.Print "Got "; result; " after "; attempts; " attempts"
    Debug.Print 1 / 0                   ' Resume Next skips this line
    Debug.Print "The end"
    Exit Sub
Failed:
    Debug.Print "Failed: "; Err.Description
    If Err.Source = "Fetch" Then Resume
    Resume Next
End Sub
```
```text
Failed: Server busy
Failed: Server busy
Got data after 3 attempts
Failed: Division by zero
The end
```

### The Err object

| Member | Meaning |
|---|---|
| `Err.Number` | The error number; 0 when there is no error. It is the default member: `If Err Then` and `Err = 0` work. |
| `Err.Description` | The text. For errors the engine raises it starts with the standard text for the number and may add detail after a colon. For errors from the application's objects it is their message. |
| `Err.Source` | Where the error was raised: the name of the script file, or the source given to `Err.Raise`. |
| `Err.Line` | The line where the error was raised, in whichever procedure that was. (An extension; Visual Basic's `Erl` does not exist.) |
| `Err.Clear` | Resets all of them. |
| `Err.Raise number [, source] [, description]` | Raises an error. |

`Err` is cleared by `Err.Clear`, by any `Resume`, by any `On Error` statement, and when a procedure that is handling an error is left. Leaving a procedure that merely used `On Error Resume Next` does not clear it, so the caller can still look at `Err.Number`.

### Raising errors

`Err.Raise` raises an error as if it had happened at that statement. The number is any `Long` except 0. For errors of your own, Visual Basic's convention is `vbObjectError` plus a number of your choosing, which cannot be mistaken for one of the engine's. Without a description the error gets the standard text for the number, or "Application-defined or object-defined error".

`Error n` as a statement is the same as `Err.Raise n`.

```vb run
Const ErrTooOld = vbObjectError + 100

Sub SetAge(ByVal age As Long)
    If age > 150 Then Err.Raise ErrTooOld, "SetAge", "Nobody is " & age
    Debug.Print "Age set to "; age
End Sub

Sub Main()
    On Error GoTo Failed
    SetAge 30
    SetAge 300
    Exit Sub
Failed:
    If Err.Number = ErrTooOld Then
        Debug.Print Err.Source; " refused: "; Err.Description
    Else
        Err.Raise Err.Number, Err.Source, Err.Description      ' not ours: pass it on
    End If
End Sub
```
```text
Age set to 30
SetAge refused: Nobody is 300
```

### Errors nothing handles

In the application, an error that no procedure handles ends the event procedure, and the application switches to its error page, which shows the message, the script file and the line, and a button to go back. An unhandled error while the application starts (in module-level code or `Sub Main`) stops it from starting.

```vb app file=Home.bas
Option Explicit

Page Home
    Button btnPlain
        Caption = "Read, unprotected"
    End Button
    Button btnCareful
        Caption = "Read, with a handler"
    End Button
    Label lblResult
    End Label

    Private Sub btnPlain_Click()
        lblResult.Caption = Storage.Disk1.Read("missing.txt")
    End Sub

    Private Sub btnCareful_Click()
        On Error GoTo Failed
        lblResult.Caption = Storage.Disk1.Read("missing.txt")
        Exit Sub
    Failed:
        lblResult.Caption = "Could not read (" & Err.Number & "): " & Err.Description
    End Sub
End Page
```
```text
[open Page.Home]
[click btnCareful]
? Page.Home.lblResult.Caption
Could not read (440): Disk1: there is no file "missing.txt".
[click btnPlain]
(error page: Disk1: there is no file "missing.txt". -- In a handler for btnPlain Click. In Home.bas, line 14. Error 440.)
```

Errors raised by the application's objects (storage, pages, controls, settings) are error 440, with the object's own message as the description.

Two things cannot be caught: a script that is stopped from outside, and the step limit of the command-line runner (error 1001).

## Pages and controls

A page is a screen of the application. Everything on it is a control: a button, a text box, a panel that holds other controls. The page itself is a control too.

### Page blocks

```vb syntax
[Public | Private] Page Name
    [Inherits BaseClass]
    property lines, child blocks, and the declarations a class may contain
End Page
```

A `Page` block declares a page, the controls on it and its code together, as a Visual Basic form does.

- The block is a class called `Name`: it can have fields, procedures, properties and events, `Implements` interfaces, and be inherited from. Everything under [Classes and objects](#classes-and-objects) applies.
- When the application starts, one object of the class is created and registered as `Page.Name`. Its address in the browser is `#!/page/Name`, and the navigation bar lists it under its `Title` unless `InMenu` is `False`.
- Without `Inherits` the page is a `FormPage`: a page built from controls. `Inherits HtmlPage` makes a [page written as HTML](#html-pages). `Inherits` may also name a class or `Page` block of your own ([base pages](#base-pages)).
- `Page` is not a reserved word. It starts a block only as `Page Name` alone on a line outside procedures; everywhere else `Page` is the application's collection of pages, as in `Page.Home.Show`.

```vb app file=Order.bas
Option Explicit

Const UnitPrice = 4.5

Page Order
    Title = "Order from " & App.Title           ' a property line: any expression

    Panel pnlForm                               ' a child block: a control
        Caption = "Your order"                  ' a property line of the control
        Row rowInput                            ' child blocks nest
            Column colQuantity
                Width = 4
                TextBox txtQuantity
                    Label = "Quantity"
                    Text = "1"
                End TextBox
            End Column
            Column colGift
                CheckBox chkGift
                    Caption = "Gift wrap (+2.00)"
                End CheckBox
            End Column
        End Row
        Button btnTotal
            Caption = "Total"
        End Button
    End Panel
    Label lblTotal
        Style = "heading"
    End Label

    Private Sub btnTotal_Click()                ' an event procedure
        Dim total As Currency
        total = Val(txtQuantity.Text) * UnitPrice
        If chkGift.Value Then total = total + 2
        lblTotal.Caption = Format(total, "0.00")
    End Sub

    Private Sub txtQuantity_Enter()
        btnTotal_Click
    End Sub
End Page
```
```text
? Page.Order.Title
Order from Reference
[open Page.Order]
[type "3" into txtQuantity]
[tick chkGift]
[click btnTotal]
? Page.Order.lblTotal.Caption
15.50
[type "10" into txtQuantity]
[press Enter in txtQuantity]
? Page.Order.lblTotal.Caption
47.00
? Page.Order.chkGift.Container.Name; " on "; Page.Order.chkGift.Parent.Name
colGift on Order
```

### Property lines

A line `Name = expression` directly in the block, outside any procedure, assigns a property of the page when the page is created. Inside a child block it assigns a property of that control.

- The expression may use anything visible at that place: constants, functions, `App`, `Setting`.
- The target is one name. `Font.Bold = True` or `List(0) = "x"` are not property lines.
- In a `Page` or `Control` block the name may also be a field or property the block declares itself.
- `Set Name = expression` assigns an object.
- A value the property does not accept, or a property the control does not have, stops the application from starting.

Property lines run when the page is created, which is **before** the module-level code of any file. A variable that module-level code sets is still empty then:

```vb app file=Main.bas
Option Explicit

Public Greeting As String
Greeting = "Hello"                          ' module-level code: runs after the pages exist

Page Home
    Title = "[" & Greeting & "]"            ' too early: Greeting is still empty
    Label lblGreeting
    End Label

    Private Sub Page_Load()
        lblGreeting.Caption = Greeting      ' fine: runs when the page is shown
    End Sub
End Page
```
```text
? Page.Home.Title
[]
[open Page.Home]
? Page.Home.lblGreeting.Caption
Hello
```

### Child blocks

```vb syntax
Type name
    property lines and further child blocks
End Type
```

A child block puts a control of that type on the page, under that name. `Type` is one of the [standard control types](#the-standard-control-types), a control type a plugin adds, or a [`Control` block](#control-blocks) of your own.

- A child block holds property lines and further child blocks only, and needs its `End` line even when empty.
- Only containers (`Panel`, `Row`, `Column`, `Layout` and the like) can hold child blocks, and a [`Table`](#table-and-tablecolumn), whose child blocks are its columns.
- Property lines and child blocks are applied in the order written, top to bottom. That is also the order of the controls on screen.
- **Names are unique per page**, however deeply the controls are nested, and ignore case. A control cannot have the name of a member of the page (`Title`, `Show`, a procedure of the block).
- Every control on a page is a member of the page: `txtQuantity` above is `Page.Order.txtQuantity`, not `Page.Order.pnlForm.txtQuantity`.

Inside the block, code uses a control by its bare name (`txtQuantity.Text`), also under `Option Explicit`. `Me.txtQuantity` works too. From other code the control is reached through the page: `Page.Order.txtQuantity.Text`.

### Event procedures

A procedure of the block named `control_Event` runs when that control raises that event. `Page_Event` handles the events of the page itself. No `WithEvents` and no `Handles` is needed.

- The name is split at its **last** underscore: `btn_Save_Click` handles `Click` of the control `btn_Save`.
- The procedure takes the parameters of the event. Of the events of the standard controls only `KeyDown` has any, as in `Sub txtName_KeyDown(key, modifiers)`, and the events of a [`Grid`](#grid) about its cells.
- `Private` is usual, as in Visual Basic. An event procedure can also be called like any other procedure (`btnTotal_Click` above).
- Several event procedures may be under way at once: while one waits for a storage call, the user can click elsewhere, and that event procedure starts.
- A procedure that looks like a handler but names an event the control does not have (`btnSave_Clik`) is an ordinary procedure. It is pointed out as a warning in the System view.

A page has two events of its own: `Load`, each time it becomes the page on screen, and `Unload`, each time it stops being that.

Inside the block the page's own members can be used by their bare names (`Title = "x"`, `Show`) or through `Me`. The exception is `Close`: write `Me.Close`, because a bare `Close` is taken for Visual Basic's file statement and refused. Such a bare name means the page's member even if the file declares a variable of that name outside the page: a bare `X`, `Y`, `Width` or `Tag` in a page is the page's own. Variables declared in the procedure or in the block come first.

```vb app file=Pages.bas
Option Explicit

Page First
    Button btnNext
        Caption = "Next"
    End Button

    Private Sub Page_Load()
        Debug.Print "First: Load"
    End Sub
    Private Sub Page_Unload()
        Debug.Print "First: Unload"
    End Sub
    Private Sub btnNext_Click()
        Page.Second.Show
    End Sub
    Private Sub btnNext_Clik()              ' misspelt: never runs
    End Sub
End Page

Page Second
    Button btnBack
        Caption = "Back"
    End Button

    Private Sub Page_Load()
        Debug.Print "Second: Load"
    End Sub
    Private Sub btnBack_Click()
        Me.Close
    End Sub
End Page
```
```text
(warning: Pages.bas, line 17: 'btnNext_Clik' looks like an event handler, but 'btnNext' has no event 'Clik'; it is an ordinary procedure)
[open Page.First]
First: Load
[click btnNext]
First: Unload
Second: Load
[click btnBack]
First: Load
```

### What happens when

| When | What |
|---|---|
| The application starts | Every file is compiled. Then each `Page` block's page is created: its fields get their defaults; its property lines and child blocks are applied in order (those of a base block first); `Class_Initialize` and `Sub New` run; its event procedures are attached. Then module-level code runs, then `Sub Main`. Last, the start page named in the application definition is shown. |
| `page.Show`, the navigation bar, or the page's address | The page on screen gets `Unload`; the new page gets `Load`. |
| `page.Close` | The page gets `Unload`; the page shown before it is shown again and gets `Load`. |
| An error nothing handles | The error page is shown (`Page.Error`). Its "Go back" button closes it. |

A page is created once and lives as long as the application: its variables keep their values while other pages are shown. Use `Page_Load` for what must be fresh each time the page appears.

### Code in a page

The block's `Public` procedures, properties and variables are members of the page, usable from any script: `Page.Cart.Add "Milk"`. `Private` ones are for the block only.

```vb app file=Cart.bas
Option Explicit

Page Cart
    Title = "Cart"
    ListBox lstItems
    End ListBox

    Public Visits As Long                   ' a public variable of the page
    Private lastAdded As String

    Public Sub Add(ByVal item As String)    ' a public method of the page
        lstItems.AddItem item
        lastAdded = item
    End Sub

    Public Property Get Summary() As String
        Summary = lstItems.ListCount & " item(s), last: " & lastAdded
    End Property

    Private Sub Page_Load()
        Visits = Visits + 1
    End Sub
End Page

Sub Main()
    Page.Cart.Add "Milk"
    Page.Cart.Add "Bread"
    Debug.Print Page.Cart.Summary
End Sub
```
```text
2 item(s), last: Bread
[open Page.Cart]
? Page.Cart.Visits; " "; Page.Cart.lstItems.ListCount; " "; TypeName(Page.Cart)
1 2 Cart
> Page.Cart.lastAdded = "x"
(error 438: Object doesn't support this property or method: lastAdded)
```

### Base pages

Pages share code in two ways. Procedures and classes in any script file are visible to all pages. And pages can inherit from a common base: a class that inherits from `FormPage`, or another `Page` block.

- The base's procedures, fields and event procedures belong to every page derived from it. A base that is itself a `Page` block also passes on its controls, and is a page of its own.
- The rules for [inheritance](#inheritance) hold. An event procedure that both the base and a derived page want must be `Overridable` in the base and `Overrides` in the page, and then cannot be `Private`. Call `MyBase.Page_Load` to run the base's as well.

```vb app file=Shop.bas
Option Explicit

Class ShopPage
    Inherits FormPage

    Protected Sub Announce(ByVal text As String)
        Debug.Print Me.Name & ": " & text
    End Sub

    Protected Overridable Sub Page_Load()
        Announce "shown"
    End Sub

    Private Sub Page_Unload()
        Announce "left"
    End Sub
End Class

Page Fruit
    Inherits ShopPage
    Title = "Fruit"
End Page

Page Dairy
    Inherits ShopPage
    Title = "Dairy"

    Protected Overrides Sub Page_Load()
        MyBase.Page_Load
        Announce "cheese is on offer"
    End Sub
End Page
```
```text
[open Page.Fruit]
Fruit: shown
[open Page.Dairy]
Fruit: left
Dairy: shown
Dairy: cheese is on offer
? TypeOf Page.Dairy Is ShopPage; " "; TypeOf Page.Dairy Is FormPage; " "; TypeName(Page.Dairy); " "; Page.Dairy.Type
True True Dairy FormPage
```

### HTML pages

A page can be written as HTML instead of being built from controls: `Inherits HtmlPage`, and `Source` names the file, relative to the application's folder. The markup is AngularJS markup with Bootstrap available. Two things connect it to the script:

- **Named elements.** An element marked `ws-name="btnGreet"` is a control of the page, of type [`Element`](#element). Its events are handled by name (`Sub btnGreet_Click()`), and code reaches it as `Me.btnGreet`.
- **The model.** The page's `Public` variables are what the markup sees as `model`: `{{model.appName}}` shows one, `<input ng-model="model.userName">` lets the user edit one. Names ignore case. A value the user types is converted to the variable's declared type.

```html app file=pages/about.html
<title>About us</title>
<body>
  <h1>About {{model.appName}}</h1>
  <p>Opened <b ws-name="lblCount">0</b> times.</p>
  <input ng-model="model.userName" placeholder="Your name">
  <input ws-name="txtCity" value="Oslo">
  <button ws-name="btnGreet">Greet</button>
</body>
```
```vb app file=About.bas
Option Explicit

Page About
    Inherits HtmlPage
    Source = "pages/about.html"

    Public AppName As String            ' {{model.appName}}
    Public UserName As String           ' ng-model="model.userName"
    Private opened As Long              ' not visible to the markup

    Private Sub Page_Load()
        AppName = App.Title
        opened = opened + 1
        Me.lblCount.Text = opened
    End Sub

    Private Sub txtCity_Change()
        Debug.Print "City: " & Me.txtCity.Value
    End Sub

    Private Sub btnGreet_Click()
        Debug.Print "Hello, " & UserName & " from " & Me.txtCity.Value
        Me.btnGreet.Enabled = False
    End Sub
End Page
```
```text
? Page.About.Title; " / "; Page.About.btnGreet.Type
About us / Element
[open Page.About]
? Page.About.lblCount.Text; " "; Page.About.AppName
1 Reference
[type "Ann" into model.userName]
[type "Rome" into txtCity]
City: Rome
[click btnGreet]
Hello, Ann from Rome
? Page.About.btnGreet.Enabled
False
```

- **Write `Me.btnGreet`, not `btnGreet`.** The elements are not declared in the block, so the compiler does not know their bare names: under `Option Explicit` a bare `btnGreet` is a compile error, and without it, a new empty variable.
- The file may be a whole HTML document: its `<body>` is used, and its `<title>` becomes the page's `Title` unless the block sets one. `<script>` elements are ignored.
- `ws-name` values are fixed names, unique per page.
- A `Private` variable is not part of the model. Binding the markup to a name that is not a public variable of the page is an error.
- The markup also sees `page` (the page) and `control`.

### HTML fragments

The control type `Html` puts a piece of HTML inside a page built from controls. Elements marked `ws-name` in the fragment are controls of the page, handled by name like any other. As on an HTML page, reach them as `Me.name`.

```html app file=fragments/tip.html
<div class="alert alert-info">
  Tip: press Enter to add an item.
  <button ws-name="btnHideTip" class="btn btn-sm btn-link">Hide</button>
</div>
```
```vb app file=Home.bas
Option Explicit

Page Home
    Html fragTip
        Source = "fragments/tip.html"
    End Html
    Label lblStatus
    End Label

    Private Sub btnHideTip_Click()
        fragTip.Visible = False
        lblStatus.Caption = Me.btnHideTip.Type & " in " & Me.btnHideTip.Container.Name
    End Sub
End Page
```
```text
[open Page.Home]
[click btnHideTip]
? Page.Home.fragTip.Visible; " "; Page.Home.lblStatus.Caption
False Element in fragTip
```

### Control blocks

```vb syntax
[Public | Private] Control Name
    [Inherits BaseType]
    property lines, child blocks, and the declarations a class may contain
End Control
```

A `Control` block defines a control type of your own, built from other controls. Pages then use it like any standard type, in a child block or with `Add`.

- Like a `Page` block it is a class. What it declares `Public` is what pages see: its properties (which property lines can set), its methods, and its events.
- **Its inner controls are its own.** They are not members of the page, their names need only be unique within the block, and two controls of the type can sit on one page. From outside they are reached through the control (`cntA.lblValue`), though a well-made control offers properties instead.
- Events declared with `Event` and raised with `RaiseEvent` are handled on the page by name: `Sub cntA_Changed(...)`.
- Without `Inherits` the base is `Composite`, a plain container. `Inherits` may name another control type, for example `Inherits Button` for a button with a fixed look; the block's `Control_Event` procedures then handle the control's own events (`Sub Control_Click()`).
- A `Control` block may be in any script file; pages in other files can use it.

```vb app file=Counter.bas
Option Explicit

Control Counter
    Label lblValue
        Caption = "0"
    End Label
    Button btnUp
        Caption = "+"
    End Button

    Public Event Changed(ByVal newValue As Long)
    Public Amount As Long                   ' how much one click adds
    Private mValue As Long

    Private Sub Class_Initialize()
        Amount = 1
    End Sub

    Public Property Get Value() As Long
        Value = mValue
    End Property
    Public Property Let Value(ByVal newValue As Long)
        mValue = newValue
        lblValue.Caption = CStr(mValue)
    End Property

    Private Sub btnUp_Click()               ' the inner button's event
        Value = Value + Amount
        RaiseEvent Changed(mValue)
    End Sub
End Control

Page Score
    Counter cntHome
    End Counter
    Counter cntAway
        Amount = 5                          ' a public variable of the block
        Value = 10                          ' its Property Let runs
    End Counter
    Label lblTotal
    End Label

    Private Sub cntHome_Changed(ByVal newValue As Long)
        ShowTotal
    End Sub
    Private Sub cntAway_Changed(ByVal newValue As Long)
        ShowTotal
    End Sub
    Private Sub ShowTotal()
        lblTotal.Caption = "Total " & (cntHome.Value + cntAway.Value)
    End Sub
End Page
```
```text
[open Page.Score]
[click cntHome.btnUp]
[click cntAway.btnUp]
? Page.Score.lblTotal.Caption; " / "; Page.Score.cntAway.lblValue.Caption
Total 16 / 15
? TypeName(Page.Score.cntHome); " "; TypeOf Page.Score.cntHome Is Counter; " "; TypeOf Page.Score.cntHome Is Control
Counter True True
? Page.Score.btnUp.Caption
(error 438: Object doesn't support this property or method: btnUp)
```

Property lines of a child block are applied after the control's own `Class_Initialize` has run, so `Amount = 5` above replaces the 1 that `Class_Initialize` set.

### Pages and controls made in code

Pages can also be made while the application runs. `Set Page.Name = ...` registers a page; `Add` puts controls on any container. To handle their events, keep them in `WithEvents` variables.

```vb app file=Main.bas
Option Explicit

Dim WithEvents txtName As TextBox
Dim WithEvents btnHello As Button

Sub Main()
    Dim p As Page
    Set p = Pages.Forms.Create("Hello")         ' a FormPage
    p.Title = "Made in code"
    Set txtName = p.Add("TextBox", "txtName")
    txtName.Label = "Name"
    Set btnHello = p.Add("Button", "btnHello")
    btnHello.Caption = "Hello"
    Set Page.Hello = p                          ' registers it: now it can be shown
End Sub

Private Sub btnHello_Click()
    Debug.Print "Hello, " & txtName.Text & "!"
    Page.Hello.Remove "btnHello"
End Sub
```
```text
[open Page.Hello]
[type "Ann" into txtName]
[click btnHello]
Hello, Ann!
? UBound(Page.Hello.Controls); " "; Page.Hello.Find("btnHello") Is Nothing
0 True
> Set Page.Hello = Nothing
? Page.Hello.Title
(error 440: There is no Page instance named "Hello". Registered: Page.Error, Page.Settings.)
```

| To | Write |
|---|---|
| make a page of controls | `Pages.Forms.Create(name)` |
| make a page from an HTML file of the application, or from HTML text | `Pages.Html.CreateFromFile(path [, name])`, `Pages.Html.CreateFromText(html [, name])` |
| make another settings page | `Pages.Settings.Create(name)` |
| register a page, or replace one | `Set Page.Name = page` |
| remove a page | `Set Page.Name = Nothing` |
| walk all pages | `For Each p In Page` |

### The application's own pages

- **`Page.Error`** shows errors nothing handled. The application provides one; a script replaces it by defining its own, a `Page Error` block with `Inherits ErrorPage`. Its `Message` and `Details` are set before it is shown.
- **`Page.Settings`** lets the user change their settings. It is generated from the user settings the application declares, when the application lists the `page.settings` plugin.

Both exist before the scripts run, so `Sub Main` can use them: `Page.Settings.InMenu = False` keeps the settings page out of the navigation bar.

```vb app file=Main.bas
Option Explicit

Page Error
    Inherits ErrorPage
    Title = "Sorry"
    Button btnHome
        Caption = "Back to the start"
    End Button

    Private Sub Page_Load()
        Debug.Print "Showing: " & Message
    End Sub
    Private Sub btnHome_Click()
        Page.Home.Show
    End Sub
End Page

Page Home
    Button btnBreak
        Caption = "Break"
    End Button

    Private Sub Page_Load()
        Debug.Print "Home"
    End Sub
    Private Sub btnBreak_Click()
        Err.Raise vbObjectError + 7, "Home", "It broke"
    End Sub
End Page
```
```text
[open Page.Home]
Home
[click btnBreak]
Showing: It broke
(error page: It broke -- In a handler for btnBreak Click. In Main.bas, line 27. Error -2147221497.)
[click btnHome]
Home
? Page.Settings.Title; " "; Page.Settings.Type
Settings SettingsPage
```

### The standard control types

Every control has the members of `Control`. Containers add those of `Container`, pages those of `Page`. The System view of a running application (`#!/system`) lists every control type that is loaded, including those added by plugins and by `Control` blocks.

In these tables, *Type* is the type of a property or of a method's result. Properties of type `Array` are read as arrays starting at 0. *Default* is the value a property has before anything sets it. Assigning a value that a property does not accept is error 440, and so is assigning to a read-only property.

#### Control

| `Control` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Name` | property | String | read-only | The name given in the block or to `Add`. |
| `Type` | property | String | read-only | The control type, for example `"Button"`. |
| `Parent` | property | Container | read-only | The page the control is on (for a control inside a `Control` block: that control). `Nothing` for a page. |
| `Container` | property | Container | read-only | The control directly holding this one. `Nothing` for a page. |
| `Visible` | property | Boolean | `True` | Whether the control is shown. |
| `Enabled` | property | Boolean | `True` | Whether the user can use it. |
| `InDesignTime` | property | Boolean | read-only | `True` while the Studio's form designer draws the control, `False` in a running application. |
| `ToolTip` | property | String | `""` | A short text shown when the mouse rests on the control. |
| `Tag` | property | Variant | `""` | Anything you want to keep with the control. Nothing else uses it. |
| `TabStop` | property | Boolean | `True` | Whether the Tab key stops at the control. |
| `Cell` | property | String | `""` | In a [`Layout`](#layout): the cell or cells the control is in, such as `"B2"` or `"B1:C1"`. |
| `X` | property | Variant | `""` | In a `Layout`: distance from the left, in pixels (`5`) or percent (`"90%"`). |
| `Y` | property | Variant | `""` | In a `Layout`: distance from the top, written like `X`. |
| `Width` | property | Variant | `""` | In a `Layout`: the width, written like `X`. A `Column` and a `TableColumn` have a `Width` of their own. |
| `Height` | property | Variant | `""` | In a `Layout`: the height, written like `X`. |
| `SetFocus()` | method |  |  | Moves the keyboard focus to the control. |
| `Refresh()` | method |  |  | Redraws the control. Setting a property does that by itself. |
| `ScrollIntoView()` | method |  |  | Scrolls the page so that the control can be seen. |
| `Click()` | event |  |  | The user clicked the control. |
| `DblClick()` | event |  |  | The user double-clicked the control. |
| `GotFocus()` | event |  |  | The keyboard focus came to the control. |
| `LostFocus()` | event |  |  | The keyboard focus left the control. |
| `KeyDown(key As String, modifiers As String)` | event |  |  | A key was pressed while the control had the focus. |

- `Click` and the other events go to the innermost control they happen in, not also to the containers around it. A panel gets a `Click` only where it is clicked beside the controls in it.
- `key` is the name of the key: `"a"`, `"A"`, `"Enter"`, `"Escape"`, `"Space"`, `"ArrowUp"`, `"F2"`. `modifiers` names the keys held down with it, joined by `+` in the order `Ctrl`, `Alt`, `Shift`, `Meta`: `"Ctrl+Shift"`. It is `""` when there are none.
- A disabled control, and one in a disabled container, gets no clicks and no keys.
- `Cell`, `X`, `Y`, `Width` and `Height` are ignored outside a `Layout`.
- The form designer draws a form from its block. It runs no code of the form itself, but a `Control` block that is used on it runs its `Class_Initialize`, its property procedures and the events of the controls inside it. Ask `Me.InDesignTime` there to leave out real work, or to show an example. Nothing the application creates exists then: no pages, no `Storage` and no module-level variables with their values.

```vb app file=Main.bas
Option Explicit

Page Home
    TextBox txtName
        ToolTip = "Your first name"
        Tag = 17
    End TextBox

    Private Sub txtName_KeyDown(ByVal key As String, ByVal modifiers As String)
        If key = "Enter" Then Debug.Print "Hello, " & txtName.Text & " " & txtName.Tag
    End Sub
End Page
```
```text
[open Page.Home]
[type "Ann" into txtName]
[press Enter in txtName]
Hello, Ann 17
```

#### Container

Extends `Control`. The containers are `Panel`, `Row`, `Column`, `Layout`, `Composite`, `Html` and the pages.

| `Container` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Controls` | property | Array | read-only | The controls directly inside, as an array starting at 0. |
| `Add(type As String, name As String, Optional properties) As Control` | method | Control |  | Creates a control of that type inside this one and returns it. |
| `Remove(name As String)` | method |  |  | Removes a control, with everything in it. |
| `Find(name As String) As Control` | method | Control |  | The control of that name anywhere inside this one, or `Nothing`. |
| `Validate() As Boolean` | method | Boolean |  | Checks every input inside, at any depth, and moves the focus to the first that is wrong. `True` if all are in order. See [Input](#input). |

`Add` takes the type and the name as text: `Set b = pnlForm.Add("Button", "btnMore")`. The control goes last in the container. Its third argument is for callers written in JavaScript; from BASIC, set the properties on the control that `Add` returns.

#### Input

Extends `Control`. The controls the user enters something into: `TextBox`, `NumberBox`, `DateBox`, `CheckBox`, `ComboBox`, `ListBox`, `Grid` and `Table`.

| `Input` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Value` | property | Variant | as the content | The content in its natural type: the text of a `TextBox`, `True` or `False` for a `CheckBox`, the text of the chosen item for a `ComboBox` or `ListBox`, the number or date (Empty when there is none) for a `NumberBox` or `DateBox`, all cells as one text for a `Grid` or `Table`. |
| `Locked` | property | Boolean | `False` | The user can read but not change the content. |
| `Required` | property | Boolean | `False` | The content may not be left empty. A `CheckBox` must then be ticked. |
| `Error` | property | String | `""` | What is wrong with the content. When not empty, the control is marked and this text is shown under it. |
| `Modified` | property | Boolean | read-only | Whether the content differs from what it was at the last `Reset`, or before any `Reset` from when the page was first shown. |
| `Validate() As Boolean` | method | Boolean |  | Checks the content. `False` if something is wrong with it; `Error` then says what. |
| `Reset()` | method |  |  | Accepts the present content as the new starting point: `Modified` becomes `False`, and `Error` is cleared. |
| `Change()` | event |  |  | The user changed the content. Not raised when code assigns it. |
| `Validating()` | event |  |  | The content is being checked. Set `Error` to refuse it. |

A control is checked when the user leaves it after changing it, when code calls its `Validate`, and when code calls `Validate` of the page or of a container around it. The user can always leave; only the mark and the text stay.

A check goes like this: `Error` is cleared; if the content is wrong by itself, such as letters in a `NumberBox` or a number above its `Max`, `Error` says so; if the control is `Required` and empty, `Error` becomes `"This is required."`; otherwise `Validating` is raised, and the check waits until the handler has finished, also if that takes time. The control is in order if `Error` is still empty. A handler that fails with an error counts as a refusal.

- `Validate` of a page or container passes over controls the user cannot change: hidden, disabled or locked ones, and those in a hidden or disabled container.
- Otherwise a control without `Required` and without a `Validating` handler has nothing to be checked by. It keeps the `Error` that code gave it, and is in order if that is empty.

```vb app file=Main.bas
Option Explicit

Page Home
    TextBox txtName
        Label = "Name"
        Required = True
    End TextBox
    TextBox txtQty
        Label = "Quantity"
        Text = "1"
    End TextBox
    Button btnSave
        Caption = "Save"
    End Button

    Private Sub txtQty_Validating()
        If Val(txtQty.Text) <= 0 Then txtQty.Error = "Enter a number above zero."
    End Sub

    Private Sub btnSave_Click()
        If Not Validate() Then Exit Sub
        Debug.Print "Saved " & txtQty.Value & " for " & txtName.Value
        txtName.Reset
        txtQty.Reset
    End Sub
End Page
```
```text
[open Page.Home]
[type "none" into txtQty]
[leave txtQty]
? Page.Home.txtQty.Error; " "; Page.Home.txtQty.Modified
Enter a number above zero. True
[click btnSave]
? Page.Home.txtName.Error
This is required.
[type "Ann" into txtName]
[type "3" into txtQty]
[click btnSave]
Saved 3 for Ann
? "["; Page.Home.txtQty.Error; "] "; Page.Home.txtQty.Modified
[] False
```

Differs from Visual Basic: `Validating` has no `Cancel` parameter and cannot keep the user in the control; a script refuses a value by setting `Error`. `Change` is raised only by what the user does.

#### Page

Extends `Container`. The page types are `FormPage`, `HtmlPage`, `ErrorPage` and `SettingsPage`.

| `Page` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Title` | property | String | `""` | Shown at the top of the page and in the navigation bar. |
| `InMenu` | property | Boolean | `True` | Whether the navigation bar lists the page. |
| `Show()` | method |  |  | Makes the page the one on screen. The page must be registered. |
| `Close()` | method |  |  | Leaves the page and returns to the one shown before it. |
| `Load()` | event |  |  | The page has become the one on screen. |
| `Unload()` | event |  |  | The page has stopped being the one on screen. |

#### FormPage

A page built from controls. The base of a `Page` block that has no `Inherits`.

| `FormPage` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `ShowTitle` | property | Boolean | `True` | Whether the title is drawn as a heading at the top of the page. |

#### ErrorPage

Extends `FormPage`. Shows an error to the user.

| `ErrorPage` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Message` | property | String | `""` | The error's description. The application sets it before showing the page. |
| `Details` | property | String | `""` | What was going on, the script file and line, and the error number. |

#### SettingsPage

Extends `FormPage`. Lets the user see and change their settings. Provided by the `page.settings` plugin.
 It has no members of its own; `Refresh` brings it in line with the stored settings.

#### HtmlPage

A page written as HTML; see [HTML pages](#html-pages).

| `HtmlPage` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Html` | property | String | `""` | The markup itself, as text. |
| `Source` | property | String | `""` | A file of the application to load the markup from. Start-up waits for it. |
| `Model` | property | Variant | the public variables | What the markup sees as `model`. In a `Page` block: the block's `Public` variables. |
| `LoadFile(path As String)` | method |  |  | Loads the markup from a file of the application and waits until it is in place. |

#### Panel

A container that groups controls, optionally in a box with a caption. A panel that is not `Enabled` disables everything in it.

| `Panel` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | A heading for the group. A panel with a caption is drawn as a box. |
| `Border` | property | Boolean | `False` | Draws the box even without a caption. |

#### Row and Column

A `Row` lays the controls in it out side by side; they wrap on narrow screens. It has no members of its own. Put `Column`s in it to set widths.

The `Width` of a `Column` is its own: an Integer, in twelfths of the row, 1 to 12. 0, the default, shares the space evenly.

#### Layout

A container with columns and rows. Each control in it fills cells, or has an exact place. Provided by the `page.layout` plugin, which the application has to list.

| `Layout` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Columns` | property | String | `""` | The widths of the columns, separated by commas; up to 26. When empty there are as many equal columns as the cells in use need. |
| `Rows` | property | String | `""` | The heights of the rows, written the same way. Rows beyond these are as high as what is in them. |
| `Stack` | property | Boolean | `True` | Whether the cells are put one below the other on a narrow screen. |

A size is one of these, and they can be mixed:

| Size | Meaning |
|---|---|
| `200` | pixels |
| `25%` | a part of the layout, after the gaps between the cells are taken off, so `"50%, 50%"` fits |
| `Auto` | as large as the content |
| `*`, `2*` | a share of what is left; `2*` gets twice as much as `*` |

Cells are named as in a spreadsheet: a letter for the column and a number for the row.

- **In a cell.** A control with a `Cell` fills it. A range such as `"A1:A3"` fills all the cells in it. The rows grow with their content.
- **At an exact place.** A control with an `X` or a `Y` is put there, measured from the corner of its `Cell`, or of the whole layout if it has none. It can cover other controls, and does not make its row grow. `Width` and `Height` set its size.
- **Neither.** The control takes the next free cell, from left to right and top to bottom.
- `Cell` may name a row that `Rows` does not; the row is added. Naming a column that `Columns` does not have is error 440.
- Where controls overlap, the one written later lies on top.
- On a narrow screen (under 768 pixels, where a `Row` wraps too) the cells are stacked in reading order, unless `Stack` is `False`. Exact places stay as they are. Only a control that has its cell to itself then gets a line of its own.

```vb app file=Main.bas
Option Explicit

Page Home
    Layout layMain
        Columns = "200, *, *"               ' pixels; * shares what is left
        ListBox lstNotes
            Cell = "A1:A3"                  ' fills these cells
        End ListBox
        TextBox txtTitle
            Cell = "B1:C1"
        End TextBox
        Button btnHelp
            Caption = "?"
            X = "90%"                       ' of the layout
            Y = 5                           ' pixels
        End Button
        Label lblNew
            Caption = "New"
            Cell = "B2"
            X = 5                           ' pixels from the corner of B2
        End Label
    End Layout
End Page
```
```text
[open Page.Home]
> Page.Home.txtTitle.Cell = "b3:c2"
? Page.Home.txtTitle.Cell
B2:C3
> Page.Home.txtTitle.Cell = "D1"
(error 440: txtTitle.Cell is D1, but layMain has only the columns A to C.)
> Page.Home.btnHelp.X = "far"
(error 440: btnHelp.X must be a number of pixels, or a percentage such as "50%" (got "far").)
```

#### Composite

A container whose inner controls are its own members rather than the page's. It has no members of its own. It is the base of a `Control` block that has no `Inherits`.

#### Html

A container showing a fragment of HTML; see [HTML fragments](#html-fragments).

| `Html` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Html` | property | String | `""` | The markup itself, as text. |
| `Source` | property | String | `""` | A file of the application to load the markup from. Start-up waits for it. |
| `Model` | property | Variant | an empty object | What the markup sees as `model` when the page is not an HTML page. |
| `LoadFile(path As String)` | method |  |  | Loads the markup from a file of the application and waits until it is in place. |

#### Label

Text.

| `Label` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | The text. |
| `Style` | property | String | `"text"` | One of `"text"`, `"heading"`, `"subheading"`, `"muted"`. |

#### TextBox

A box the user types into. An [`Input`](#input), whose `Value` is the same as its `Text`.

| `TextBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Text` | property | String | `""` | What the box holds. |
| `Label` | property | String | `""` | A caption above the box. |
| `Placeholder` | property | String | `""` | Greyed text shown while the box is empty. |
| `Multiline` | property | Boolean | `False` | Several lines instead of one. |
| `Rows` | property | Integer | `4` | Height in lines, when `Multiline`. |
| `Password` | property | Boolean | `False` | Shows dots instead of the characters. |
| `Enter()` | event |  |  | The user pressed Enter in a single-line box. |

#### NumberBox

A box for a number. An [`Input`](#input), whose `Value` is the number, or Empty.

| `NumberBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Label` | property | String | `""` | A caption above the box. |
| `Placeholder` | property | String | `""` | Greyed text shown while the box is empty. |
| `Min` | property | Variant | `""` | The lowest number allowed; `""` for no limit. |
| `Max` | property | Variant | `""` | The highest number allowed; `""` for no limit. |
| `Decimals` | property | Variant | `""` | What is typed is rounded to this many decimals, 0 to 15; `""` keeps all. |
| `Increment` | property | Double | `1` | What the keys arrow up and arrow down add or take off. |
| `NumberFormat` | property | String | `""` | How the number is shown while the user is not in the box, in the patterns of [`Format`](#format), such as `"#,##0.00"`. |

Text that is not a number stays in the box. `Value` is then Empty, and the box is marked when the user leaves it. Commas between thousands and a `$` in front are accepted.

#### DateBox

A box for a date: the browser's own date field, with its calendar, in the order of day, month and year that the user's browser is set to. An [`Input`](#input), whose `Value` is the date, or Empty. It has no time of day.

| `DateBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Label` | property | String | `""` | A caption above the box. |
| `Min` | property | Variant | `""` | The first date allowed; `""` for no limit. |
| `Max` | property | Variant | `""` | The last date allowed; `""` for no limit. |

```vb app file=Main.bas
Option Explicit

Page Home
    NumberBox numQty
        Label = "Quantity"
        Min = 1
        Max = 10
    End NumberBox
    DateBox datDue
        Label = "Due"
        Min = #1/1/2026#
    End DateBox
End Page
```
```text
[open Page.Home]
? IsEmpty(Page.Home.numQty.Value)
True
[type "12" into numQty]
[leave numQty]
? Page.Home.numQty.Error
This must be from 1 to 10.
[type "7" into numQty]
[leave numQty]
? Page.Home.numQty.Value * 2; " ["; Page.Home.numQty.Error; "]"
14 []
> Page.Home.datDue.Value = DateSerial(2026, 12, 14)
? Format(Page.Home.datDue.Value + 1, "yyyy-mm-dd"); " "; Page.Home.datDue.Validate()
2026-12-15 True
```

#### Button

A command button.

| `Button` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | The text on the button. |
| `Style` | property | String | `"primary"` | A Bootstrap button style: `"primary"`, `"secondary"`, `"success"`, `"danger"`, `"warning"`, `"info"`, `"light"`, `"dark"`, each also as `"outline-..."`, or `"link"`. |

#### CheckBox

A box the user ticks. An [`Input`](#input), whose `Value` is a Boolean: `True` when ticked, `False` at first. `Click` is raised when the user ticks or clears the box, after `Change`; `Value` is already the new state.

| `CheckBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | The text beside the box. |

#### ComboBox

A drop-down list to choose one item from. Items are text. An [`Input`](#input), whose `Value` is the same as its `Text`. `Click` means that the user chose an item; it comes after `Change`.

| `ComboBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Label` | property | String | `""` | A caption above the list. |
| `List` | property | Array | empty | The items. Read it as an array starting at 0; assign an array to replace them all. |
| `ListIndex` | property | Integer | `-1` | Position of the selected item, from 0; -1 when nothing is selected. |
| `ListCount` | property | Integer | read-only | The number of items. |
| `Text` | property | String | `""` | The selected item's text, or `""`. Assigning selects the first item with that text, or nothing. |
| `AddItem(item As String, Optional index As Integer)` | method |  |  | Adds an item at the end, or before position `index` (from 0). |
| `RemoveItem(index As Integer)` | method |  |  | Removes the item at that position. |
| `Clear()` | method |  |  | Removes all items. |

#### ListBox

A list to choose one item from. Items are text. An [`Input`](#input), whose `Value` is the same as its `Text`. `Click` means that the user chose an item, and `DblClick` that the user double-clicked one. `Change` comes before `Click`, and only if the item was not the chosen one already.

| `ListBox` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `List` | property | Array | empty | The items. Read it as an array starting at 0; assign an array to replace them all. |
| `ListIndex` | property | Integer | `-1` | Position of the selected item, from 0; -1 when nothing is selected. |
| `ListCount` | property | Integer | read-only | The number of items. |
| `Text` | property | String | `""` | The selected item's text, or `""`. Assigning selects the first item with that text, or nothing. |
| `AddItem(item As String, Optional index As Integer)` | method |  |  | Adds an item at the end, or before position `index` (from 0). |
| `RemoveItem(index As Integer)` | method |  |  | Removes the item at that position. |
| `Clear()` | method |  |  | Removes all items. |

```vb app file=Main.bas
Option Explicit

Page Home
    ListBox lstFruit
    End ListBox

    Private Sub Page_Load()
        lstFruit.List = Array("apple", "pear", "plum")     ' replaces all items
        lstFruit.AddItem "fig"                              ' at the end
        lstFruit.AddItem "kiwi", 0                          ' before the first
        lstFruit.Text = "pear"                              ' selects by text
    End Sub

    Private Sub lstFruit_Click()
        Debug.Print "Chosen: " & lstFruit.Text & " at " & lstFruit.ListIndex
    End Sub
End Page
```
```text
[open Page.Home]
? Join(Page.Home.lstFruit.List, ", "); " / "; Page.Home.lstFruit.ListIndex; " of "; Page.Home.lstFruit.ListCount
kiwi, apple, pear, plum, fig / 2 of 5
[choose "plum" in lstFruit]
Chosen: plum at 3
> Page.Home.lstFruit.RemoveItem 3
? Page.Home.lstFruit.ListIndex; " ["; Page.Home.lstFruit.Text; "]"
-1 []
> Page.Home.lstFruit.ListIndex = 9
(error 440: lstFruit.ListIndex must be from -1 to 3 (got 9).)
```

Differs from Visual Basic: `List` is read and assigned as a whole array, and `lst.List(2)` reads one item, but an item cannot be assigned (`lst.List(2) = "x"`); use `RemoveItem` and `AddItem`. There is no `ItemData`, `Selected` or multiple selection.

#### Grid

Cells by row and column number, counted from 1, holding whatever is put in them. An [`Input`](#input). Provided by the `page.grid` plugin, which the application has to list.

| `Grid` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Cells` | property | Object | read-only | What is in a cell: `grd.Cells(row, column)`, to read and to assign. An empty cell is Empty. |
| `CellErrors` | property | Object | read-only | What is wrong with a cell, or `""`: `grd.CellErrors(row, column)`, to read and to assign. |
| `RowCount` | property | Long | `10` | The number of rows. |
| `ColumnCount` | property | Long | `5` | The number of columns. |
| `Headings` | property | String | `""` | The texts above the columns, separated by commas. |
| `CurrentRow` | property | Long | `1` | The row of the current cell; 0 when there are no rows. |
| `CurrentColumn` | property | Variant | `1` | The column of the current cell. |
| `VisibleRows` | property | Integer | `10` | How many rows are shown at most; more are scrolled. In a `Layout` the grid fills its cell instead. |
| `FrozenColumns` | property | Integer | `0` | How many columns stay in place when the rest is scrolled sideways. |
| `Clear()` | method |  |  | Empties all cells. A `Table` loses all its records. |
| `SelectCell(row As Long, column)` | method |  |  | Makes a cell the current one and scrolls to it. |
| `Undo()` | method |  |  | Takes back the last change by the user. |
| `Redo()` | method |  |  | Does again what was taken back. |
| `CellChanged(row As Long, column)` | event |  |  | The user changed a cell. Raised once for each cell, also after a paste, `Undo` or `Redo`. |
| `CellValidating(row As Long, column)` | event |  |  | A cell is being checked. Assign `CellErrors` to refuse it. |
| `CurrentCellChanged(row As Long, column)` | event |  |  | The user went to another cell. |

| To | Do |
|---|---|
| move | arrow keys, Tab, Page Up and Page Down, Home and End; with Ctrl to the edge |
| replace a cell | start typing |
| change what is in it | F2 or a double-click |
| accept | Enter (goes down), Tab (goes right), or click elsewhere |
| give up the change | Escape |
| select a range | Shift with the arrow keys, or drag; Ctrl+A for everything |
| empty cells | Delete |
| copy, cut, paste | Ctrl+C, Ctrl+X, Ctrl+V, also to and from Excel |
| take back, do again | Ctrl+Z, Ctrl+Y |

- Tab leaves the grid after the last cell, and Shift+Tab before the first.
- What the user types in a `Grid` is taken for what it looks like: a number, a date, or text. In a [`Table`](#table-and-tablecolumn) the column says what it is.
- A single value that is pasted fills everything that is selected.
- `Value` is the whole content as text: a line for each row, the cells separated by tabs. Assigning it puts everything back as it was, so it can be kept in a file.
- `Undo` takes back what the user did, not what scripts did. After a script assigned `Value` or called `Clear` there is nothing left to take back.

```vb app file=Main.bas
Option Explicit

Page Home
    Grid grdWeek
        RowCount = 5
        ColumnCount = 3
        Headings = "Morning, Afternoon, Evening"
    End Grid

    Private Sub Page_Load()
        grdWeek.Cells(1, 2) = "Dentist"
    End Sub

    Private Sub grdWeek_CellChanged(ByVal row As Long, ByVal column As Long)
        Debug.Print row & ", " & column & ": [" & grdWeek.Cells(row, column) & "]"
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.grdWeek.Cells(1, 2)
Dentist
[type "Bakery" into grdWeek(2, 1)]
2, 1: [Bakery]
> Page.Home.grdWeek.Undo
2, 1: []
> Page.Home.grdWeek.Cells(9, 1) = "x"
(error 440: grdWeek: there is no row 9; it has 5.)
```

#### Table and TableColumn

A `Table` holds records in named columns. It extends [`Grid`](#grid): everything above applies, except that `ColumnCount` and `Headings` are read-only. Its columns are child blocks. Cells are reached by row number and column name, `tbl.Cells(2, "colQty")`; a column number works too. The events give the name of the column.

| `Table` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `AllowAddRows` | property | Boolean | `False` | There is an empty row at the end, which becomes a record when the user types in it. |
| `AllowDeleteRows` | property | Boolean | `False` | Ctrl+Delete removes the selected rows. |
| `Controls` | property | Array | read-only | The columns, as an array starting at 0. |
| `AddRow(ParamArray values)` | method |  |  | Adds a record. The values are for the columns in order, without those that have a `Formula`; what is left out is Empty. |
| `RemoveRow(row As Long)` | method |  |  | Removes a record. Those after it move up. |
| `SortBy(column, Optional descending As Boolean)` | method |  |  | Shows the records in the order of a column; `""` for the order of their row numbers. |
| `TotalOf(column) As Variant` | method | Variant |  | The total of a column, as its `Total` says, or the sum if that is empty. |
| `Add(type As String, name As String, Optional properties) As Control` | method | Control |  | Adds a column: `tbl.Add("TableColumn", "colNote")`. |
| `Remove(name As String)` | method |  |  | Removes a column. |
| `Find(name As String) As Control` | method | Control |  | The column of that name, or `Nothing`. |

| `TableColumn` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | The heading. If empty, the name of the column. |
| `Kind` | property | String | `"Text"` | What the cells hold: see below. |
| `Choices` | property | Variant | empty | For the kind `Choice`: an array of texts, or one text with commas. Read it as an array starting at 0. |
| `NumberFormat` | property | String | `""` | How numbers and dates are shown, in the patterns of [`Format`](#format). |
| `Align` | property | String | `""` | `"Left"`, `"Center"` or `"Right"`. If empty, numbers are on the right, ticks in the middle and the rest on the left. |
| `Locked` | property | Boolean | `False` | The user can read but not change the cells. |
| `Required` | property | Boolean | `False` | The cells may not be left empty. |
| `Min` | property | Variant | `""` | The lowest number or first date allowed; `""` for no limit. |
| `Max` | property | Variant | `""` | The highest number or last date allowed; `""` for no limit. |
| `Formula` | property | String | `""` | A BASIC expression that works out the cells. |
| `Total` | property | String | `""` | `"Sum"`, `"Average"`, `"Count"`, `"Min"` or `"Max"`, shown in a row that stays at the bottom. |

The `Width` of a `TableColumn` is its own: an Integer, in pixels. 0, the default, shares what is left. The user can drag the edge of a heading.

| Kind | Holds | Entered with |
|---|---|---|
| `Text` | text | typing |
| `Number` | a number | typing |
| `Money` | a number, shown with two decimals | typing |
| `Date` | a date | typing, in the order of the user's browser or as 2026-12-14; or the calendar |
| `Check` | `True` or `False` | a click or the space bar |
| `Choice` | one of `Choices` | a list |

- **Calculated columns.** A `Formula` can use the other columns of the row by name, the built-in functions, and public functions of the scripts. It is worked out again when the row changes. If it fails in a row, the cell shows `#Error`, its tip says why, and `Cells` gives Empty. A formula that cannot be used at all, or that needs itself, stops the application from starting.
- **A wrong entry** stays in the cell as typed and is marked. Until it is put right `Validate` is `False`, and formulas and totals treat the cell as empty. If what was typed is not of the column's kind, `Cells` gives Empty too.
- **From a script** a value of the wrong kind, such as `"abc"` in a `Number` column, is error 440. A value of the right kind that breaks a rule, such as a number below `Min`, is stored and marked.
- **Checking.** `Validate` checks every cell the user can change, moves to the first that is wrong and names it in `Error`.
- **Sorting.** A click on a heading sorts by it, another turns the order round, a third returns to the order of the row numbers. Row numbers belong to the records and stay the same.
- **Saving.** `Value` has the names of the columns in its first line and leaves out columns with a `Formula`. On loading columns are matched by name, so a file still loads after a column was added or moved.
- Column names are unique on the page, like the names of all controls.

```vb app file=Main.bas
Option Explicit

Page Home
    Table tblOrders
        AllowAddRows = True
        TableColumn colItem
            Caption = "Item"
            Required = True
        End TableColumn
        TableColumn colQty
            Caption = "Quantity"
            Kind = "Number"
            Min = 1
        End TableColumn
        TableColumn colPrice
            Caption = "Price"
            Kind = "Money"
        End TableColumn
        TableColumn colAmount
            Caption = "Amount"
            Kind = "Money"
            Formula = "colQty * colPrice"
            Total = "Sum"
        End TableColumn
    End Table

    Private Sub Page_Load()
        tblOrders.AddRow "Pen", 3, 1.5
        tblOrders.AddRow "Ink", 2, 2.25
    End Sub

    Private Sub tblOrders_CellValidating(ByVal row As Long, ByVal column As String)
        If column = "colItem" Then
            If tblOrders.Cells(row, column) = "Gold" Then tblOrders.CellErrors(row, column) = "We do not sell gold."
        End If
    End Sub

    Private Sub tblOrders_CellChanged(ByVal row As Long, ByVal column As String)
        Debug.Print column & " changed, total " & Format(tblOrders.TotalOf("colAmount"), "#,##0.00")
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.tblOrders.Cells(1, "colAmount")
4.5
[type "4" into tblOrders(1, "colQty")]
colQty changed, total 10.50
[type "many" into tblOrders(1, "colQty")]
colQty changed, total 4.50
? Page.Home.tblOrders.CellErrors(1, "colQty")
Enter a number.
[type "Gold" into tblOrders(3, "colItem")]
colItem changed, total 4.50
? Page.Home.tblOrders.Validate(); " "; Page.Home.tblOrders.Error
False Row 1, Quantity: Enter a number.
> Page.Home.tblOrders.Cells(1, "colQty") = 3
? Page.Home.tblOrders.Validate(); " "; Page.Home.tblOrders.Error
False Row 3, Item: We do not sell gold.
> Page.Home.tblOrders.RemoveRow 3
? Page.Home.tblOrders.Validate(); " "; Page.Home.tblOrders.TotalOf("colAmount")
True 9
> Storage.Disk1.Write "orders.txt", Page.Home.tblOrders.Value
? Replace(Replace(Storage.Disk1.Read("orders.txt"), vbTab, ", "), vbLf, " / ")
colItem, colQty, colPrice / Pen, 3, 1.5 / Ink, 2, 2.25
```

#### Tabs and Tab

Sheets one behind the other, with a row of captions to choose from. A [`Container`](#container) that holds only `Tab` blocks; a `Tab` is a container for anything. Provided by the `page.panes` plugin, which the application has to list.

| `Tabs` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Current` | property | String | `""` | The name of the tab in front, or `""` if there is none. |
| `TabChanged()` | event |  |  | The user chose another tab. |
| `TabClose(tab As String)` | event |  |  | The user pressed the close button of a tab. The tab stays until a script removes it. |

| `Tab` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Caption` | property | String | `""` | The text to choose the tab by. If empty, its name. |
| `Marked` | property | Boolean | `False` | Shows a dot after the caption, for example for unsaved changes. |
| `CanClose` | property | Boolean | `False` | Shows a close button. |

- What is on a tab stays as the user left it while another is in front.
- When the tab in front is hidden or removed, the one that takes its place comes to the front.

```vb app file=Main.bas
Option Explicit

Page Home
    Tabs tabMain
        Tab tabItems
            Caption = "Items"
            TextBox txtItem
            End TextBox
        End Tab
        Tab tabNotes
            Caption = "Notes"
            CanClose = True
        End Tab
    End Tabs

    Private Sub tabMain_TabClose(ByVal tab As String)
        tabMain.Remove tab
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.tabMain.Current
tabItems
> Page.Home.tabMain.Current = "tabNotes"
> Page.Home.tabMain.Remove "tabNotes"
? Page.Home.tabMain.Current
tabItems
> Page.Home.tabMain.Current = "tabNotes"
(error 440: tabMain.Current must be the name of one of its visible tabs (got "tabNotes").)
```

#### SplitPane

Two controls with a divider between them that the user can move, with the mouse or with the arrow keys. A [`Container`](#container) for at most two controls; to put more into a pane, put a container there. Provided by the `page.panes` plugin.

| `SplitPane` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Direction` | property | String | `"Horizontal"` | `"Horizontal"`: side by side. `"Vertical"`: one above the other. |
| `Sized` | property | String | `"First"` | Which of the two has the size in `Position`, `"First"` or `"Second"`. The other takes the rest. |
| `Position` | property | Variant | `"50%"` | The size of that pane: a number of pixels, or a percentage such as `"30%"`. |
| `MinSize` | property | Integer | `60` | How small, in pixels, the user can make a pane. |
| `Resized()` | event |  |  | The user moved the divider. `Position` has the new size. |

- When one of the two is hidden, the other has all the space.
- After the user moved the divider, `Position` is in pixels if it was before, and a percentage if it was that.
- It fills the pane, tab or `Layout` cell it is in. Elsewhere give it a `Height`.

#### Tree

Items in branches that open and close. Provided by the `page.panes` plugin.

| `Tree` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Items` | property | Array | empty | The items as paths, such as `"docs/a.txt"`. The branches come from the paths; one that ends in `/` is a branch even with nothing in it. |
| `Selected` | property | String | `""` | The path of the selected item, or `""`. Assigning it opens the branches that lead to it. |
| `Expand(path As String)` | method |  |  | Opens a branch, and those that lead to it. |
| `Collapse(path As String)` | method |  |  | Closes a branch. |
| `IsBranch(path As String) As Boolean` | method | Boolean |  | Whether the item can hold others. |
| `ItemSelected(path As String)` | event |  |  | The user went to another item. |
| `ItemOpened(path As String)` | event |  |  | The user double-clicked an item that is not a branch, or pressed Enter on it. |

Items are shown in the order they are given. Branches that are open stay open when `Items` is assigned again.

```vb app file=Main.bas
Option Explicit

Page Home
    Tree treDocs
    End Tree

    Private Sub Page_Load()
        treDocs.Items = Array("docs/", "docs/a.txt", "read me.txt")
        treDocs.Selected = "docs/a.txt"
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.treDocs.Selected; " "; Page.Home.treDocs.IsBranch("docs")
docs/a.txt True
> Page.Home.treDocs.Collapse "docs"
? Page.Home.treDocs.Selected
docs
> Page.Home.treDocs.Selected = "nothing.txt"
(error 440: treDocs has no item "nothing.txt".)
```

#### WebFrame

Shows another web page inside this one. Provided by the `page.panes` plugin.

| `WebFrame` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Address` | property | String | `""` | The web address of the page, or a file of the application. `""` shows nothing. |
| `Caption` | property | String | `""` | What the page is, for those who cannot see it. |
| `Reload()` | method |  |  | Opens the page anew. |
| `Send(message As String)` | method |  |  | Sends a text to the page, which gets it as the browser's `message` event. |
| `Loaded()` | event |  |  | A page has arrived in the frame. |
| `MessageReceived(message As String)` | event |  |  | The page sent a text with `parent.postMessage`. Only messages of the page at `Address` are passed on. |

Many web sites do not let themselves be shown inside another page; the frame then stays empty. A page from another address cannot reach your application, nor the other way round, except through messages.

#### CodeEditor

An editor for source text, the one the Studio writes applications with. An [`Input`](#input). Provided by the `page.code` plugin, which brings about 570 KB of its own; a release holds them only if the application lists the plugin.

| `CodeEditor` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Text` | property | String | `""` | The text. Its lines end with `vbLf`. |
| `Language` | property | String | `"Basic"` | What it is written in: `"Basic"`, `"HTML"`, `"CSS"`, `"JavaScript"` or `"Plain"`. |
| `FileName` | property | String | `""` | The name of the file the text is from, as the `Project` knows it. |
| `Project` | property | Object | `Nothing` | The program the text is part of. `Nothing` means the running application. |
| `GoToLine(line As Long)` | method |  |  | Goes to the editor and selects a line, counted from 1. With 0 the cursor stays where it was. |
| `Apply(steps As Array)` | method |  |  | Changes the text in several places as one step of undo. Each step is an array of objects with the members `from`, `to` and `insert`; positions count from 0 in the text that the step before left. |
| `Undo()` | method |  |  | Takes back the last change. |
| `Redo()` | method |  |  | Makes the change again that was taken back last. |
| `Jumped(fromLine As Long, file As String, line As Long)` | event |  |  | The user went to a declaration. If it is in another file, the page has to show that file. |

`Value` is the same as `Text`. `Apply`, `Undo` and `Redo` need the editor on screen; otherwise they are error 440.

All languages have colours, line numbers, folding, and finding and replacing with Ctrl+F. For BASIC the editor also

- lists what can come next, after a dot or while a name is typed, and at any time with Ctrl+Space. Tab takes the choice; Enter does too once you have used the arrow keys, and otherwise begins a new line
- shows the parameters of the procedure being called, with the current one marked
- underlines mistakes, writes the end of a block when you press Enter after its first line, and gives keywords and names their usual capitals when you leave a line
- tells what a name is when the mouse rests on it, and goes to its declaration with F12 or Ctrl+click
- has two lists above the text: objects, and the events and procedures of one. Choosing an event that has no procedure yet writes an empty one

It describes your own procedures, classes and properties with the comment directly above them. It offers nothing where the type of a variable is not declared.

Escape and then Tab leaves the editor with the keyboard.

```vb app file=Main.bas
Option Explicit

Page Home
    CodeEditor codMacro
        Text = "MsgBox 1"
    End CodeEditor

    Private Sub codMacro_Change()
        Debug.Print Len(codMacro.Text)
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.codMacro.Language; " "; Page.Home.codMacro.Modified
Basic False
> Page.Home.codMacro.Text = "MsgBox 2"
? Page.Home.codMacro.Modified
True
> Page.Home.codMacro.Language = "Cobol"
(error 440: codMacro.Language must be one of Basic, HTML, CSS, JavaScript, Plain (got "Cobol").)
```

#### PropertyGrid

Names and values in a list, each with the editor that fits it: a list for fixed choices, a check box for `True` and `False`, several lines for long texts. Provided by the `page.properties` plugin.

| `PropertyGrid` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Target` | property | Object | `Nothing` | The control whose properties are shown and changed. |
| `Properties` | property | Array | empty | What to show when there is no `Target`, from a plugin. |
| `PropertyChanged(name As String, value)` | event |  |  | The user gave a property another value. The `Target`, if there is one, already has it. |
| `PropertyReset(name As String)` | event |  |  | The user set a property back to its usual value. |
| `PropertyOpened(name As String)` | event |  |  | The user clicked a value that cannot be changed here. |

- A value is taken when the user leaves the box or presses Enter, in a text of several lines Ctrl+Enter. Escape brings back what was there.
- A property that is not at its usual value is shown in bold, with a button that sets it back.
- If the `Target` refuses a value, the reason is shown below it.
- `Properties` is for plugins written in JavaScript that keep the values elsewhere, as the form designer does. The members of its objects are listed in `plugins/page.properties.js`. A script uses `Target`.

```vb app file=Main.bas
Option Explicit

Page Home
    Button btnSample
        Caption = "Sample"
    End Button
    PropertyGrid prgSample
    End PropertyGrid

    Private Sub Page_Load()
        Set prgSample.Target = btnSample
    End Sub

    Private Sub prgSample_PropertyChanged(ByVal name As String, ByVal value)
        Debug.Print name; " = "; value
    End Sub
End Page
```
```text
[open Page.Home]
? Page.Home.prgSample.Target.Caption; " "; Page.Home.prgSample.InDesignTime
Sample False
> Page.Home.prgSample.Target = 5
(error 440: prgSample.Target must be a control (got 5).)
```

#### Alert

A message in a coloured box. Hide it with `Visible = False` until there is something to say.

| `Alert` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Text` | property | String | `""` | The message. |
| `Style` | property | String | `"info"` | The colour: `"primary"`, `"secondary"`, `"success"`, `"danger"`, `"warning"`, `"info"`, `"light"`, `"dark"`. |

#### Element

An element of an HTML page or fragment that is marked `ws-name`. Not used in child blocks.

| `Element` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Text` | property | Variant | `Nothing` | Text to show in the element. `Nothing` until code assigns it; the element then keeps what the HTML gave it. |
| `Value` | property | Variant | `Nothing` | The value of an `input`, `select` or `textarea`; `True` or `False` for a check box. `Nothing` until the element has been on screen. |
| `Change()` | event |  |  | The user changed the value of the element. |

## What scripts see of the application

### The names

Besides what the scripts declare themselves and the built-in functions, a script sees these names. They ignore case, like everything else.

| Name | What it is | Example |
|---|---|---|
| `Storage`, `Page`, `Script` | The *instances* of a facility, by name. | `Storage.Disk1.Read("a.txt")`, `Page.Home.Show` |
| `Storages`, `Pages`, `Scripts` | The *plugins* of a facility, by name: the makers of instances. | `Storages.Virtual.Create("Disk2")` |
| `Setting` | The application's settings. | `Setting.App("notesFolder")`, `Setting.User("showTips")` |
| `App` | The application itself. | `App.Title` |
| `MsgBox`, `InputBox` | Dialogs. | `If MsgBox("Sure?", vbYesNo) = vbYes Then` |
| `Debug.Print` | Output to the System view. | `Debug.Print total` |

A facility is a kind of thing the application is built from. Which facilities exist depends on the application definition (`facilities` in `app.settings.js`); the three above are the standard ones. A facility a plugin author adds appears the same way, under its singular and plural names. The System view (`#!/system`) shows every facility, plugin and instance of the running application.

Under `Option Explicit` these names count as declared.

### Instances and plugins

```vb app file=Main.bas
Option Explicit

Sub Main()
    Dim disk, names As String

    ' Singular: an instance by name.
    Storage.Disk1.Write "hello.txt", "Hello"
    Debug.Print Storage.Disk1.Read("hello.txt"); " from "; Storage.Disk1.Name

    ' Plural: a plugin by name. Set registers what it makes as a new instance.
    Set Storage.Scratch = Storages.Memory.Create("Scratch")
    Storage.Scratch.Write "temp.txt", "kept in memory only"

    ' For Each walks the instances of a facility ...
    For Each disk In Storage
        names = names & disk.Name & " "
    Next
    Debug.Print "Disks: "; names

    ' ... and the plugins.
    names = ""
    For Each disk In Storages
        names = names & disk.Name & " " & disk.Version & "; "
    Next
    Debug.Print "Storage plugins: "; names
End Sub
```
```text
Hello from Disk1
Disks: Disk1 Scratch 
Storage plugins: Memory 1.0.0; Virtual 1.0.0; 
? Storage.Scratch.Read("temp.txt")
kept in memory only
> Set Storage.Scratch = Nothing
? Storage.Scratch.Read("temp.txt")
(error 440: There is no Storage instance named "Scratch". Registered: Storage.Disk1.)
```

- `Facility.Name` is the instance registered under that name. A name that is not registered is error 440; the message lists the names that are.
- `Set Facility.Name = object` registers an instance, replacing one of the same name. The object must be what the facility requires (a storage for `Storage`, a page for `Page`); otherwise the statement fails with a message listing what is missing. `Set Facility.Name = Nothing` removes the instance.
- `Facilities.Name` is a plugin. Its members are the functions the plugin offers, plus `Name` and `Version`.
- The instances listed under `resources` in the application definition exist before any script runs, and so do the pages the application supplies itself, `Page.Error` and `Page.Settings`. The pages of `Page` blocks exist before module-level code runs.

### Storage

A storage is a small file system: text files in folders.

| `Storage` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Name` | property | String | read-only | The name of the disk. |
| `Read(path As String) As String` | method | String |  | The text of a file. Fails if there is no such file. |
| `Write(path As String, value As String)` | method |  |  | Creates or replaces a file, creating its folders as needed. The value must be text. |
| `Delete(path As String) As Boolean` | method | Boolean |  | Removes a file, or a folder with everything in it. `True` if something was removed. |
| `Exists(path As String) As Boolean` | method | Boolean |  | `True` for a file or a folder. |
| `List(Optional folder As String) As Array` | method | Array |  | The names directly inside a folder (the root when left out), sorted, as an array starting at 0. Folder names end with `/`. Fails if there is no such folder. |
| `MakeFolder(path As String)` | method |  |  | Creates a folder and its parents. Not an error if it exists. |
| `Changed(path As String)` | event |  |  | Raised after `Write`, `Delete` and `MakeFolder`, with the path. |

- Paths use `/` between folders (`\` means the same). A leading `/` is optional; `""` is the root folder. `.` and `..` are not allowed. Names are case-sensitive.
- Files hold text. To store anything else, convert it (`CStr`, `Join`, `Format`) and convert back when reading (`CLng`, `Split`, `CDate`).
- Every method takes a moment; the script waits for it (see [Calls that take time](#calls-that-take-time)).
- Failures are error 440 with a message saying what is wrong.

| Plugin | Makes | Functions |
|---|---|---|
| `Storages.Virtual` | Disks kept in the browser's local storage: they survive reloads, belong to this user on this browser, and hold about 5 MB in all. | `Create(name)` opens the disk of that name, creating it if needed. `Exists(name)`. `List()` gives the names of the application's disks. `Remove(name)` deletes a disk with everything on it. |
| `Storages.Memory` | Disks kept in memory: gone when the page is reloaded. | `Create(name)` |

```vb app file=Main.bas
Option Explicit

Dim WithEvents disk As Storage          ' any storage; its Changed event is handled below

Sub Main()
    Dim name
    Set disk = Storage.Disk1
    disk.Write "notes/today.txt", "Buy milk"
    disk.Write "notes/old/monday.txt", "Call Ann"
    disk.MakeFolder "drafts"

    For Each name In disk.List()                    ' the root folder
        Debug.Print "/"; name
    Next
    For Each name In disk.List("notes")
        Debug.Print "/notes/"; name
    Next

    Debug.Print disk.Read("notes/today.txt")
    Debug.Print disk.Exists("notes/old"); " "; disk.Exists("notes/tomorrow.txt")
    Debug.Print disk.Delete("notes/old"); " "; disk.Delete("notes/old")

    On Error Resume Next
    Debug.Print disk.Read("notes/tomorrow.txt")
    Debug.Print Err.Number; ": "; Err.Description
    Err.Clear
    disk.Write "count.txt", 42                      ' not text
    Debug.Print Err.Number; ": "; Err.Description
End Sub

Private Sub disk_Changed(ByVal path As String)
    Debug.Print "Changed: "; path
End Sub
```
```text
Changed: notes/today.txt
Changed: notes/old/monday.txt
Changed: drafts
/drafts/
/notes/
/notes/old/
/notes/today.txt
Buy milk
True False
Changed: notes/old
True False
440: Disk1: there is no file "notes/tomorrow.txt".
440: Disk1: Write expects text as its value (got number).
```

### Script

Each script file of the application is registered as `Script.<Name>`, the name being the file name without its extension: `Main.bas` is `Script.Main`. There is seldom a reason to use these, because every public procedure can be called directly. They matter for code that is loaded while the application runs:

| `Script` | Kind | Type | Default | Notes |
|---|---|---|---|---|
| `Name` | property | String | read-only | The file name. |
| `Language` | property | String | read-only | `"Basic"`. |
| `Source` | property | String | read-only | The source text. |
| `Run()` | method |  |  | Runs the module-level code of the module, once. |
| `Invoke(name As String, Optional arguments)` | method |  |  | Calls a public procedure by name, with the arguments that follow, and returns its result. |
| `Has(name As String) As Boolean` | method | Boolean |  | `True` if there is a public procedure of that name. |

`Scripts.Basic.CreateFromText(source [, name])` compiles source text into a module. `Set Script.Name = ...` registers it, and `Run` runs its module-level code. From then on its public procedures, classes and variables are part of the program like those of any script file. Source that does not compile is error 440, with the compiler's messages as the description.

```vb app file=Main.bas
Option Explicit

Sub Main()
    Dim source As String
    source = "Public Rate" & vbLf & _
             "Rate = 0.25" & vbLf & _
             "Function WithTax(ByVal amount)" & vbLf & _
             "    WithTax = amount * (1 + Rate)" & vbLf & _
             "End Function"
    Set Script.Tax = Scripts.Basic.CreateFromText(source, "Tax")
    Script.Tax.Run
    Debug.Print Script.Tax.Invoke("WithTax", 100); " "; Script.Tax.Has("WithTax"); " "; Script.Main.Name
End Sub
```
```text
125 True Main.bas
? WithTax(200)
250
> Set Script.Bad = Scripts.Basic.CreateFromText("x = = 1", "Bad")
(error 440: Bad, line 1: Expected an expression but found '=')
```

### Setting

`Setting.App` holds the values fixed in the application definition (`settings`). `Setting.User` holds the values each user can change (`userSettings`); they are kept in that user's browser.

| Expression | Does |
|---|---|
| `Setting.App("key")` | The value. A nested value is reached with a dotted key: `Setting.App("limits.title")`. An unknown key is error 440. |
| `Setting.App.Get("key", fallback)` | The value, or `fallback` if there is no such setting. |
| `Setting.App.Has("key")` | `True` if the setting exists. |
| `Setting.User("key")` | The user's value, or the declared default if the user has not set one. An undeclared key is error 440. |
| `Setting.User("key") = value` | Stores the user's value, at once. A value of the wrong kind is error 440. |
| `Setting.User.Get("key")`, `Setting.User.Set "key", value` | The same as the two lines above. |
| `Setting.User.Has("key")` | `True` if the setting is declared. |
| `Setting.User.IsSet("key")` | `True` if the user has a value of their own. |
| `Setting.User.Reset "key"`, `Setting.User.ResetAll` | Back to the default: one setting, or all. |

Keys ignore case. Application settings cannot be assigned. A user setting has the type of its declared default: true or false, a number, text, or one of a list of choices.

```vb app file=Main.bas
Option Explicit

Sub Main()
    Debug.Print Setting.App("notesFolder"); " "; Setting.App("limits.title"); " "; Setting.App.Get("colour", "blue")
    Debug.Print Setting.User("pageSize"); " "; Setting.User("sortOrder"); " "; Setting.User.IsSet("pageSize")

    Setting.User("pageSize") = 25
    Debug.Print Setting.User("pageSize"); " "; Setting.User.IsSet("pageSize")
    Setting.User.Reset "pageSize"
    Debug.Print Setting.User("pageSize")

    On Error Resume Next
    Setting.User("sortOrder") = "random"
    Debug.Print Err.Description
    Err.Clear
    Setting.App("notesFolder") = "elsewhere"
    Debug.Print Err.Description
End Sub
```
```text
notes 60 blue
10 A to Z False
25 True
10
User setting "sortOrder" expects one of "A to Z", "Z to A" (got "random").
Application settings are fixed; only user settings can be changed (Setting.User).
```

### App

| Member | Value |
|---|---|
| `App.Id` | The `id` of the application definition. |
| `App.Title` | Its `title`. |
| `App.Version` | Its `version`. |
| `App.Description` | Its `description`. |

All are read-only. Visual Basic's `App.Path`, `App.EXEName` and the rest do not exist.

### MsgBox and InputBox

```vb syntax
MsgBox prompt [, buttons] [, title]
answer = MsgBox(prompt [, buttons] [, title])
text = InputBox(prompt [, title] [, default])
```

`MsgBox` shows a message and waits until the user presses a button; its result says which. `InputBox` asks for a line of text; it returns the text, or `""` if the user cancels. Without a title both show the application's title. The script waits for the answer, and the user cannot use the page behind the dialog meanwhile.

`buttons` is a sum of one constant from each group:

| Group | Constants |
|---|---|
| Buttons | `vbOKOnly` (the default), `vbOKCancel`, `vbAbortRetryIgnore`, `vbYesNoCancel`, `vbYesNo`, `vbRetryCancel` |
| Icon | `vbCritical`, `vbQuestion`, `vbExclamation`, `vbInformation` |
| Which button Enter presses | `vbDefaultButton1` (the default), `vbDefaultButton2`, `vbDefaultButton3` |

The result is one of `vbOK`, `vbCancel`, `vbAbort`, `vbRetry`, `vbIgnore`, `vbYes`, `vbNo`. Pressing Esc answers Cancel when there is a Cancel button. The values of all these constants are under [Constants](#constants).

```vb app file=Main.bas
Option Explicit

Page Home
    Button btnDelete
        Caption = "Delete"
    End Button
    Button btnRename
        Caption = "Rename"
    End Button
    Label lblName
        Caption = "report.txt"
    End Label

    Private Sub btnDelete_Click()
        If MsgBox("Delete " & lblName.Caption & "?", vbYesNo + vbQuestion + vbDefaultButton2, "Confirm") <> vbYes Then
            Debug.Print "Kept"
            Exit Sub
        End If
        Debug.Print "Deleted"
    End Sub

    Private Sub btnRename_Click()
        Dim newName As String
        newName = InputBox("New name:", , lblName.Caption)
        If newName = "" Then Exit Sub               ' cancelled, or nothing typed
        lblName.Caption = newName
        MsgBox "Renamed to " & newName, vbInformation
    End Sub
End Page
```
```text
[open Page.Home]
[click btnDelete]
(MsgBox "Confirm" question: Delete report.txt? [Yes] [No] -> No)
Kept
[answer Yes]
[click btnDelete]
(MsgBox "Confirm" question: Delete report.txt? [Yes] [No] -> Yes)
Deleted
[answer "summary.txt"]
[click btnRename]
(InputBox "Reference": New name: [report.txt] -> summary.txt)
(MsgBox "Reference" information: Renamed to summary.txt [OK] -> OK)
[answer Cancel]
[click btnRename]
(InputBox "Reference": New name: [summary.txt] -> Cancel)
? Page.Home.lblName.Caption
summary.txt
```

- Both accept named arguments: `MsgBox prompt:="Done", title:="Backup"`.
- Visual Basic's further arguments (help file, context, screen position) are accepted and ignored. There are no modal-level constants (`vbApplicationModal`, `vbSystemModal`) and no fourth default button.
- Run from the command line (`tools/basic.js`), `MsgBox` prints its prompt and answers `vbOK`, and `InputBox` returns its default text.

### Types for declarations

After `As`, and in `TypeOf ... Is`, a script can name:

| Kind | Names |
|---|---|
| Built-in | `Byte` `Integer` `Long` `Single` `Double` `Currency` `Boolean` `String` `Date` `Object` `Variant` `Collection` `Dictionary` |
| Declared in scripts | every `Class`, `Interface` and `Enum`; every `Page` and `Control` block |
| Control types | `Button`, `TextBox`, `ListBox`, `FormPage` and every other control type that is loaded |
| Kinds of object | `Control`, `Container`, `Page`, and every facility: `Storage`, `Script` |

A variable of a control type or a kind of object starts as `Nothing` and accepts only objects of that kind; `Set` with another object is error 13. An unknown type name is a compile error. The members of application objects are not checked by the compiler, even through a typed variable: a member that does not exist is error 438 when the statement runs.

```vb app file=Main.bas
Option Explicit

Page Home
    Button btnGo
    End Button
    TextBox txtName
    End TextBox
End Page

Sub Main()
    Dim b As Button, c As Control, p As Page, d As Storage
    Set b = Page.Home.btnGo
    Set c = Page.Home.txtName           ' any control fits
    Set p = Page.Home
    Set d = Storage.Disk1
    Debug.Print TypeName(b); " "; TypeName(c); " "; TypeName(p); " "; TypeOf c Is TextBox; " "; TypeOf p Is Container
End Sub
```
```text
Button TextBox Home True True
> Dim b As Button: Set b = Page.Home.txtName
(error 13: Type mismatch)
> Dim t As TextBox: Set t = Page.Home.txtName: t.Colour = "red"
(error 438: Object doesn't support this property or method: Colour)
```

`TypeName` of a control is its control type; of a page or control made by a block, the name of the block.

### Events of application objects

Inside a `Page` or `Control` block, the events of its controls are handled by name, with nothing to declare ([Event procedures](#event-procedures)). Anywhere else, put the object in a `WithEvents` variable, as for [events of classes](#events): the `Storage` example above listens to a disk that way, and [Pages and controls made in code](#pages-and-controls-made-in-code) listens to controls.

An event procedure for an application object runs as an activity of its own. It starts when the object raises the event, but, unlike with `RaiseEvent` in a class, the code that caused the event does not wait for the procedure to finish, and an error in it does not come back to that code: it goes to the error page.

### Calls that take time

Reading storage, showing a dialog and loading a file take time in a browser. In a script they are ordinary calls: the statement finishes when the answer is there.

- While a procedure waits for storage or a file, the page stays usable. The user can click another button, and that event procedure runs meanwhile. Disable a button while its work is under way if a second click would do harm. (A dialog covers the page, so the user cannot click behind it.)
- Module-level variables and the page's controls are shared by everything that runs. A procedure that waits may find them changed when it continues.
- A loop that runs for long does not freeze the page either: the engine pauses it every few milliseconds to let the browser work.

### How application objects behave

Pages, controls, storages and the other objects of the application are not written in BASIC. A few rules apply to all of them:

- Member names ignore case. A member that does not exist is error 438.
- A method without arguments can be written without parentheses: `disk.List` is `disk.List()`.
- Named arguments cannot be used with them (error 446). `MsgBox` and `InputBox` are the exception.
- A list comes back as an array starting at 0, and it is a copy: changing an element does not change the object. Assign the whole list, or use the object's methods.
- Numbers, text, `True` and `False`, and dates pass both ways unchanged. "No object" arrives as `Nothing`.
- An error inside such an object is error 440, with the object's message as `Err.Description`.

## Built-in functions

All names ignore case. A type character may follow the name (`Left$`, `Chr$`) and changes nothing. A procedure of your own with the same name takes the place of the built-in one.

Unless a row says otherwise:

- arguments are converted as needed (`Len(123)` is 3; `Sqr("16")` is 4), and an argument that cannot be converted is error 13;
- a `Null` argument is error 94 (Visual Basic returns `Null` from many of these);
- an argument out of range is error 5;
- optional arguments are shown in brackets, and only `MsgBox` and `InputBox` take named arguments.

Functions from Visual Basic 6 that Visual Basic 5 lacks are included: `Replace`, `Split`, `Join`, `InStrRev`, `StrReverse`, `Round`, `MonthName`, `WeekdayName`.

### Text

Positions in text count from 1. Functions with a `compare` argument take `vbBinaryCompare` (case matters) or `vbTextCompare` (case ignored); without it they follow the file's `Option Compare`.

| Function | Gives | Example | Result |
|---|---|---|---|
| `Len(text)` | The number of characters. | `Len("hello")` | `5` |
| `Left(text, n)` | The first `n` characters. | `Left("hello", 2)` | `he` |
| `Right(text, n)` | The last `n` characters. | `Right("hello", 3)` | `llo` |
| `Mid(text, start [, length])` | The part from position `start`, to the end or `length` characters long. `start` below 1 is error 5. There is no `Mid` statement for replacing part of a text. | `Mid("hello", 2, 3)`<br>`Mid("hello", 4)` | `ell`<br>`lo` |
| `InStr([start,] text, find [, compare])` | The position of the first `find` in `text` at or after `start`; 0 if there is none. With `compare`, `start` must be given too. | `InStr("hello", "l")`<br>`InStr(4, "hello", "l")`<br>`InStr(1, "Hello", "h", vbTextCompare)`<br>`InStr("hello", "z")` | `3`<br>`4`<br>`1`<br>`0` |
| `InStrRev(text, find [, start [, compare]])` | The position of the last `find`, searching backwards from `start` (the end if left out); 0 if there is none. | `InStrRev("a/b/c", "/")`<br>`InStrRev("a/b/c", "/", 3)` | `4`<br>`2` |
| `UCase(text)` | In capitals. | `UCase("Hello")` | `HELLO` |
| `LCase(text)` | In small letters. | `LCase("Hello")` | `hello` |
| `Trim(text)` | Without spaces at either end. Only spaces are removed, not tabs or line breaks. | `"[" & Trim("  a b  ") & "]"` | `[a b]` |
| `LTrim(text)` | Without spaces at the start. | `"[" & LTrim("  a ") & "]"` | `[a ]` |
| `RTrim(text)` | Without spaces at the end. | `"[" & RTrim(" a  ") & "]"` | `[ a]` |
| `Space(n)` | `n` spaces. | `"[" & Space(3) & "]"` | `[   ]` |
| `String(n, character)` | One character `n` times. The character is the first of a text, or a character code. | `String(3, "x")`<br>`String(2, 65)` | `xxx`<br>`AA` |
| `Replace(text, find, replacement [, start [, count [, compare]]])` | `text` with every `find` replaced, or the first `count` of them. With `start`, the result begins at that position of `text`. | `Replace("a-b-c", "-", "+")`<br>`Replace("a-b-c", "-", "+", 1, 1)`<br>`Replace("a-b-c", "-", "+", 3)` | `a+b+c`<br>`a+b-c`<br>`b+c` |
| `Split(text [, delimiter [, limit [, compare]]])` | An array, starting at 0, of the parts of `text` between delimiters (a space if left out). At most `limit` parts; the last takes the rest. `Split("")` is an empty array. | `Split("a,b,c", ",")(1)`<br>`UBound(Split("a b c"))`<br>`Split("a,b,c", ",", 2)(1)`<br>`UBound(Split(""))` | `b`<br>`2`<br>`b,c`<br>`-1` |
| `Join(array [, delimiter])` | The elements of an array as one text, with the delimiter (a space if left out) between them. `Null` elements count as `""`. | `Join(Array("a", "b", 3), "-")`<br>`Join(Array(1, 2))` | `a-b-3`<br>`1 2` |
| `StrComp(a, b [, compare])` | -1 if `a` sorts before `b`, 0 if they are equal, 1 if after. `Null` if either is `Null`. | `StrComp("a", "b")`<br>`StrComp("a", "A", vbTextCompare)` | `-1`<br>`0` |
| `StrReverse(text)` | The characters in reverse order. | `StrReverse("abc")` | `cba` |
| `Asc(text)` | The character code of the first character. `""` is error 5. | `Asc("A")` | `65` |
| `AscW(text)` | The same as `Asc`. | `AscW("é")` | `233` |
| `Chr(code)` | The character with that code, 0 to 65535. | `Chr(65)` | `A` |
| `ChrW(code)` | The same as `Chr`. | `ChrW(233)` | `é` |
| `Val(text)` | The number at the start of the text, ignoring spaces; 0 if there is none. Never fails on text. Reads `&H` and `&O` numbers. | `Val("12.5 kg")`<br>`Val(" 1 234")`<br>`Val("abc")`<br>`Val("&H1F")` | `12.5`<br>`1234`<br>`0`<br>`31` |
| `Str(number)` | The number as text, with a space in front unless it is negative. | `"[" & Str(5) & "]"`<br>`Str(-5)`<br>`"[" & Str(0.5) & "]"` | `[ 5]`<br>`-5`<br>`[ 0.5]` |
| `Hex(number)` | The whole number in hexadecimal. Negative numbers as 16-bit values, or 32-bit below -32768. `Null` gives `Null`. | `Hex(255)`<br>`Hex(-1)` | `FF`<br>`FFFF` |
| `Oct(number)` | The whole number in octal; otherwise as `Hex`. | `Oct(8)` | `10` |
| `Format(value [, pattern])` | The value as text, laid out by a pattern; see [Format](#format). | `Format(1234.5, "#,##0.00")` | `1,234.50` |

Differs from Visual Basic:

- Text is Unicode throughout. `Asc` and `Chr` work with Unicode character codes, as `AscW` and `ChrW` do; there is no ANSI code page, and no `LenB`, `AscB` or `StrConv`.
- `Str` keeps the zero before a decimal point: `Str(0.5)` is `" 0.5"`, not `" .5"`.
- `Split` gives an array of Variants, not of Strings.

### Format

`Format(value)` without a pattern is `CStr(value)`, except that `Format(Null)` is `""`. The pattern decides how the value is read: a pattern with `0` or `#` is a number pattern; otherwise one with date letters is a date pattern.

**Numbers**

| In the pattern | Means |
|---|---|
| `0` | a digit, or 0 if there is none there |
| `#` | a digit, or nothing if there is none there |
| `.` | the decimal point |
| `,` | between digit places: thousands separators. Just before the decimal point or at the end: divide by 1000. |
| `%` | multiply by 100 and show the percent sign |
| `E+00` `E-00` | scientific notation |
| `"text"` or `\c` | literal text, or one literal character |
| `positive;negative;zero` | up to three patterns separated by semicolons |

The number is rounded to the places shown, with halves **away from zero**. (`Round`, `CInt` and assignments round halves to the even neighbour.)

| Example | Result |
|---|---|
| `Format(1234.567, "0.00")` | `1234.57` |
| `Format(1234.567, "#,##0.0")` | `1,234.6` |
| `Format(5, "000")` | `005` |
| `Format(0.5, "#.##")` | `.5` |
| `Format(0.256, "0.0%")` | `25.6%` |
| `Format(2.5, "0")` | `3` |
| `Round(2.5)` | `2` |
| `Format(1234567, "#,##0,")` | `1,235` |
| `Format(12345, "0.00E+00")` | `1.23E+04` |
| `Format(7, "0 ""km""")` | `7 km` |
| `Format(-5, "0.0;(0.0);zero")` | `(5.0)` |
| `Format(0, "0.0;(0.0);zero")` | `zero` |
| `Format("12.5", "0.00")` | `12.50` |
| `Format("abc", "0.00")` | `abc` |

**Dates and times**

| In the pattern | Means |
|---|---|
| `d` `dd` | day of the month, without or with a leading zero |
| `ddd` `dddd` | name of the day, short or in full |
| `m` `mm` | month number; minutes when it follows `h` or comes before `s` |
| `mmm` `mmmm` | name of the month, short or in full |
| `yy` `yyyy` | year, two or four digits |
| `h` `hh` | hour; 12-hour when the pattern has `AM/PM`, else 24-hour |
| `n` `nn` | minutes |
| `s` `ss` | seconds |
| `AM/PM` `am/pm` `A/P` `a/p` | morning or afternoon marker |
| `q` `y` `w` `ww` | quarter, day of the year, day of the week (Sunday is 1), week of the year |
| `"text"` or `\c` | literal text, or one literal character |

Day and month names are always English.

| Example | Result |
|---|---|
| `Format(Now, "yyyy-mm-dd")` | `2026-12-14` |
| `Format(Now, "yyyy-mm-dd hh:nn:ss")` | `2026-12-14 15:30:45` |
| `Format(Now, "dddd, d mmmm yyyy")` | `Monday, 14 December 2026` |
| `Format(Now, "d mmm yy")` | `14 Dec 26` |
| `Format(Now, "h:nn AM/PM")` | `3:30 PM` |
| `Format(Now, "hh:mm")` | `15:30` |
| `Format(Now, """Week"" ww")` | `Week 51` |
| `Format("2026-12-25", "dddd")` | `Friday` |

**Named formats**

| Example | Result |
|---|---|
| `Format(1234.5, "General Number")` | `1234.5` |
| `Format(1234.5, "Fixed")` | `1234.50` |
| `Format(1234.567, "Standard")` | `1,234.57` |
| `Format(0.256, "Percent")` | `25.60%` |
| `Format(1234.5, "Currency")` | `$1,234.50` |
| `Format(-1234.5, "Currency")` | `($1,234.50)` |
| `Format(12345.678, "Scientific")` | `1.23E+04` |
| `Format(1, "Yes/No")` | `Yes` |
| `Format(0, "True/False")` | `False` |
| `Format(1, "On/Off")` | `On` |
| `Format(Now, "General Date")` | `12/14/2026 3:30:45 PM` |
| `Format(Now, "Long Date")` | `Monday, December 14, 2026` |
| `Format(Now, "Medium Date")` | `14-Dec-26` |
| `Format(Now, "Short Date")` | `12/14/2026` |
| `Format(Now, "Long Time")` | `3:30:45 PM` |
| `Format(Now, "Medium Time")` | `03:30 PM` |
| `Format(Now, "Short Time")` | `15:30` |

**Text**: `>` gives capitals, `<` small letters; `@` is a character or a space, `&` a character or nothing, filled from the right unless the pattern has `!`.

| Example | Result |
|---|---|
| `Format("abc", ">")` | `ABC` |
| `"[" & Format("abc", "@@@@@") & "]"` | `[  abc]` |
| `"[" & Format("abc", "!@@@@@") & "]"` | `[abc  ]` |

Differs from Visual Basic: formats do not follow the regional settings of the computer. The decimal point is always `.`, the thousands separator `,`, the currency sign `$`, and dates are month first. There is no `FormatNumber`, `FormatCurrency`, `FormatPercent` or `FormatDateTime`.

### Numbers

| Function | Gives | Example | Result |
|---|---|---|---|
| `Abs(n)` | The value without its sign. | `Abs(-3.5)` | `3.5` |
| `Sgn(n)` | -1, 0 or 1 for a negative, zero or positive number. | `Sgn(-2)` | `-1` |
| `Int(n)` | The nearest whole number below: rounds down. | `Int(2.7)`<br>`Int(-2.7)` | `2`<br>`-3` |
| `Fix(n)` | The whole part: rounds towards zero. | `Fix(2.7)`<br>`Fix(-2.7)` | `2`<br>`-2` |
| `Round(n [, digits])` | Rounded to that many decimals (0 if left out); a half goes to the even neighbour. | `Round(2.5)`<br>`Round(3.5)`<br>`Round(2.675, 2)`<br>`Round(1234.5678, 1)` | `2`<br>`4`<br>`2.68`<br>`1234.6` |
| `Sqr(n)` | The square root. A negative number is error 5. | `Sqr(16)` | `4` |
| `Exp(n)` | e to the power `n`. | `Exp(1)` | `2.71828182845905` |
| `Log(n)` | The natural logarithm. Zero or less is error 5. | `Log(10)`<br>`Log(100) / Log(10)` | `2.30258509299405`<br>`2` |
| `Sin(n)` | The sine of an angle in radians. | `Sin(0)` | `0` |
| `Cos(n)` | The cosine. | `Cos(0)` | `1` |
| `Tan(n)` | The tangent. | `Tan(0)` | `0` |
| `Atn(n)` | The arctangent, in radians. | `Atn(1) * 4` | `3.14159265358979` |
| `Rnd([n])` | A random number from 0 up to, but not including, 1. `Rnd(0)` repeats the last one; a negative `n` starts a sequence that depends on `n`. | `Rnd < 1`<br>`Int(Rnd * 6) + 1` | `True`<br>`5` |
| `Randomize [seed]` | A statement: starts a new sequence for `Rnd`, from the seed or, without one, from the clock. | | |

`Rnd` gives the same sequence every time the application starts, as in Visual Basic. Call `Randomize` once, in `Sub Main`, for numbers that differ from run to run. After `Randomize` with the same seed the sequence repeats:

```vb run
Dim first, second
Randomize 42
first = Rnd
Randomize 42
second = Rnd
Debug.Print first = second; " "; first >= 0 And first < 1
```
```text
True True
```

### Conversion

Each converts its argument as an assignment to a variable of that type would; see [How values convert](#how-values-convert). A value that does not convert is error 13, one outside the range of the type error 6.

| Function | Gives | Example | Result |
|---|---|---|---|
| `CBool(v)` | `True` or `False`. | `CBool(2)`<br>`CBool("false")` | `True`<br>`False` |
| `CByte(v)` | A whole number, 0 to 255. | `CByte(200.4)`<br>`CByte(256)` | `200`<br>error 6 |
| `CInt(v)` | A whole number in `Integer` range. Halves go to the even neighbour. | `CInt(2.5)`<br>`CInt(3.5)`<br>`CInt("12")`<br>`CInt(40000)` | `2`<br>`4`<br>`12`<br>error 6 |
| `CLng(v)` | A whole number in `Long` range. | `CLng("42")`<br>`CLng(-2.5)` | `42`<br>`-2` |
| `CSng(v)` | A number with 7 significant digits. | `CSng(3.14159265358979)` | `3.141593` |
| `CDbl(v)` | A number. | `CDbl("1.5")` | `1.5` |
| `CCur(v)` | A number with 4 decimals. | `CCur(1.23456)` | `1.2346` |
| `CStr(v)` | Text. | `CStr(1.5)`<br>`CStr(True)`<br>`CStr(#2026-12-14#)` | `1.5`<br>`True`<br>`12/14/2026` |
| `CDate(v)` | A date. | `CDate("2026-12-14")`<br>`CDate("12/14/2026 3:30 PM")`<br>`CDate(46000.5)` | `12/14/2026`<br>`12/14/2026 3:30:00 PM`<br>`12/9/2025 12:00:00 PM` |
| `CVar(v)` | The value unchanged. | `CVar("a")` | `a` |

There is no `CDec`, `CVErr` or `CVDate`.

### Inspection

| Function | Gives | Example | Result |
|---|---|---|---|
| `IsNumeric(v)` | `True` for a number, a Boolean, `Empty`, and text that converts to a number. | `IsNumeric("12.5")`<br>`IsNumeric("12 kg")`<br>`IsNumeric("")`<br>`IsNumeric("1,000")` | `True`<br>`False`<br>`False`<br>`False` |
| `IsDate(v)` | `True` for a date, and text that converts to one. | `IsDate("2026-02-28")`<br>`IsDate("2026-02-30")`<br>`IsDate("hello")` | `True`<br>`False`<br>`False` |
| `IsEmpty(v)` | `True` for a Variant that has never been assigned. | `IsEmpty(Empty)`<br>`IsEmpty("")` | `True`<br>`False` |
| `IsNull(v)` | `True` for `Null`. | `IsNull(Null)`<br>`IsNull(Null + 1)` | `True`<br>`True` |
| `IsArray(v)` | `True` for an array. | `IsArray(Array(1, 2))`<br>`IsArray("abc")` | `True`<br>`False` |
| `IsObject(v)` | `True` for an object reference, `Nothing` included. | `IsObject(New Collection)`<br>`IsObject(Nothing)`<br>`IsObject(5)` | `True`<br>`True`<br>`False` |
| `IsMissing(parameter)` | `True` for an optional parameter without type and default that was left out of the call. See [Optional parameters](#optional-parameters). | `IsMissing(5)` | `False` |
| `TypeName(v)` | The name of the kind of value. | `TypeName(1)`<br>`TypeName(70000)`<br>`TypeName(1.5)`<br>`TypeName("a")`<br>`TypeName(True)`<br>`TypeName(Now)`<br>`TypeName(Empty)`<br>`TypeName(Null)`<br>`TypeName(Nothing)`<br>`TypeName(New Collection)`<br>`TypeName(Array(1))` | `Integer`<br>`Long`<br>`Double`<br>`String`<br>`Boolean`<br>`Date`<br>`Empty`<br>`Null`<br>`Nothing`<br>`Collection`<br>`Variant()` |
| `VarType(v)` | The same as a number; see the [`VarType` constants](#constants). | `VarType(1)`<br>`VarType("a")`<br>`VarType(Array(1)) = vbArray + vbVariant` | `2`<br>`8`<br>`True` |

For numbers, `TypeName` and `VarType` answer `Integer`, `Long` or `Double` according to the value, whatever the declared type of the variable; see [The types](#the-types). For objects, `TypeName` gives the name of the class, the control type, or the `Page` or `Control` block. `IsNumeric` accepts exactly what converts by itself, so not `"1,000"` or `"$5"`. There is no `IsError`.

### Dates and times

The examples were run on Monday 14 December 2026 at 15:30:45.

| Function | Gives | Example | Result |
|---|---|---|---|
| `Now` | The current date and time. | `Now` | `12/14/2026 3:30:45 PM` |
| `Date` | The current date. | `Date` | `12/14/2026` |
| `Time` | The current time of day. | `Time` | `3:30:45 PM` |
| `Timer` | Seconds since midnight, with fractions. | `Timer` | `55845` |
| `Year(d)` | The year. | `Year(Now)` | `2026` |
| `Month(d)` | The month, 1 to 12. | `Month(Now)` | `12` |
| `Day(d)` | The day of the month. | `Day(Now)` | `14` |
| `Hour(d)` | The hour, 0 to 23. | `Hour(Now)` | `15` |
| `Minute(d)` | The minute. | `Minute(Now)` | `30` |
| `Second(d)` | The second. | `Second(Now)` | `45` |
| `Weekday(d [, firstDay])` | The day of the week, 1 to 7, counting from Sunday or from `firstDay` (`vbMonday` and so on). | `Weekday(Now)`<br>`Weekday(Now, vbMonday)` | `2`<br>`1` |
| `DateSerial(year, month, day)` | The date. Months and days outside their range carry over. Years 0 to 29 mean 2000 to 2029, 30 to 99 mean 1930 to 1999. | `DateSerial(2026, 12, 25)`<br>`DateSerial(2026, 14, 1)`<br>`DateSerial(2026, 3, 0)` | `12/25/2026`<br>`2/1/2027`<br>`2/28/2026` |
| `TimeSerial(hour, minute, second)` | The time of day. | `TimeSerial(15, 30, 0)`<br>`TimeSerial(0, 90, 0)` | `3:30:00 PM`<br>`1:30:00 AM` |
| `DateValue(d)` | The date part. | `DateValue("December 14, 2026 3:30 PM")` | `12/14/2026` |
| `TimeValue(d)` | The time part. | `TimeValue("12/14/2026 3:30 PM")` | `3:30:00 PM` |
| `DateAdd(interval, n, d)` | The date `n` intervals later (earlier if negative). Adding months or years never runs past the end of a month. | `DateAdd("d", 30, #2026-12-14#)`<br>`DateAdd("m", 1, #2026-01-31#)`<br>`DateAdd("h", -16, #2026-12-14#)` | `1/13/2027`<br>`2/28/2026`<br>`12/13/2026 8:00:00 AM` |
| `DateDiff(interval, d1, d2 [, firstDay])` | How many interval boundaries lie between `d1` and `d2`; negative if `d2` is earlier. It counts boundaries crossed, not full intervals. | `DateDiff("d", #2026-12-14#, #2027-01-01#)`<br>`DateDiff("yyyy", #2026-12-31#, #2027-01-01#)`<br>`DateDiff("n", #8:00 AM#, #9:30 AM#)` | `18`<br>`1`<br>`90` |
| `DatePart(interval, d [, firstDay [, firstWeek]])` | One part of the date, as a number. | `DatePart("q", Now)`<br>`DatePart("y", Now)`<br>`DatePart("ww", Now)` | `4`<br>`348`<br>`51` |
| `MonthName(month [, abbreviate])` | The English name of a month. | `MonthName(12)`<br>`MonthName(12, True)` | `December`<br>`Dec` |
| `WeekdayName(day [, abbreviate [, firstDay]])` | The English name of a day of the week, day 1 being Sunday or `firstDay`. | `WeekdayName(2)`<br>`WeekdayName(1, True, vbMonday)` | `Monday`<br>`Mon` |

The intervals of `DateAdd`, `DateDiff` and `DatePart`:

| Interval | Unit | Interval | Unit |
|---|---|---|---|
| `"yyyy"` | year | `"w"` | weekday (for `DateAdd`: a day; for `DateDiff`: full weeks) |
| `"q"` | quarter | `"ww"` | week |
| `"m"` | month | `"h"` | hour |
| `"y"` | day of the year (for `DateAdd` and `DateDiff`: a day) | `"n"` | minute |
| `"d"` | day | `"s"` | second |

`Date` and `Time` are functions only: the clock cannot be set (`Date = ...` is not a statement). Dates are in the local time of the browser.

### Choosing, arrays and the rest

| Function | Gives | Example | Result |
|---|---|---|---|
| `IIf(condition, a, b)` | `a` if the condition is true, else `b`. **Both `a` and `b` are evaluated**, whichever is returned. | `IIf(1 > 2, "yes", "no")` | `no` |
| `Choose(index, v1 [, v2] ...)` | The value at position `index`, counting from 1; `Null` if there is none. All are evaluated. | `Choose(2, "a", "b", "c")`<br>`IsNull(Choose(5, "a", "b"))` | `b`<br>`True` |
| `Switch(c1, v1 [, c2, v2] ...)` | The value after the first condition that is true; `Null` if none is. All are evaluated. | `Switch(1 > 2, "a", 2 > 1, "b")` | `b` |
| `Array([v1 [, v2] ...])` | A Variant array of the values. Starts at 0, or at 1 under `Option Base 1`. | `Array("a", "b")(1)`<br>`UBound(Array())` | `b`<br>`-1` |
| `LBound(array [, dimension])` | The lowest index. | `LBound(Array(1, 2, 3))` | `0` |
| `UBound(array [, dimension])` | The highest index. An array that has no size yet is error 9. | `UBound(Array(1, 2, 3))` | `2` |
| `RGB(red, green, blue)` | A colour number from three parts, each 0 to 255. | `RGB(255, 128, 0)` | `33023` |
| `MsgBox(prompt [, buttons [, title]])` | Shows a message; the result is the button pressed. See [MsgBox and InputBox](#msgbox-and-inputbox). | | |
| `InputBox(prompt [, title [, default]])` | Asks for a line of text. | | |
| `DoEvents` | A statement: gives the browser a turn at once. Rarely needed. | | |

Because `IIf` evaluates both values, `IIf(n = 0, 0, total / n)` still divides by zero. Use `If ... Then ... Else` when one branch must not run.

```vb run
Dim i As Long, sum As Long
For i = 1 To 100000
    If i Mod 1000 = 0 Then DoEvents
    sum = sum + i Mod 7
Next
Debug.Print sum
Debug.Print MsgBox("Printed when run from the command line")
Debug.Print InputBox("Name?", , "Ann")
```
```text
300000
Printed when run from the command line
1
Ann
```

### Constants

**Text**

| Constant | Value | Meaning |
|---|---|---|
| `vbCrLf` | `Chr(13) & Chr(10)` | carriage return and line feed |
| `vbNewLine` | `Chr(13) & Chr(10)` | the same |
| `vbCr` | `Chr(13)` | carriage return |
| `vbLf` | `Chr(10)` | line feed |
| `vbTab` | `Chr(9)` | tab |
| `vbNullString` | `""` | the empty text |
| `vbNullChar` | `Chr(0)` | the character with code 0 |
| `vbBack` | `Chr(8)` | backspace |
| `vbFormFeed` | `Chr(12)` | form feed |
| `vbVerticalTab` | `Chr(11)` | vertical tab |

In a browser a line break is a single line feed. Use `vbLf` when writing text to storage, and `Split(text, vbLf)` to read lines back; `vbCrLf` leaves a carriage return at the end of each line you split that way.

**MsgBox**

| Constant | Value | Meaning |
|---|---|---|
| `vbOKOnly` | 0 | buttons: OK |
| `vbOKCancel` | 1 | OK, Cancel |
| `vbAbortRetryIgnore` | 2 | Abort, Retry, Ignore |
| `vbYesNoCancel` | 3 | Yes, No, Cancel |
| `vbYesNo` | 4 | Yes, No |
| `vbRetryCancel` | 5 | Retry, Cancel |
| `vbCritical` | 16 | icon: critical |
| `vbQuestion` | 32 | question |
| `vbExclamation` | 48 | warning |
| `vbInformation` | 64 | information |
| `vbDefaultButton1` | 0 | default button: the first |
| `vbDefaultButton2` | 256 | the second |
| `vbDefaultButton3` | 512 | the third |
| `vbOK` | 1 | result: OK |
| `vbCancel` | 2 | Cancel |
| `vbAbort` | 3 | Abort |
| `vbRetry` | 4 | Retry |
| `vbIgnore` | 5 | Ignore |
| `vbYes` | 6 | Yes |
| `vbNo` | 7 | No |

**VarType**

| Constant | Value | Meaning |
|---|---|---|
| `vbEmpty` | 0 | `Empty` |
| `vbNull` | 1 | `Null` |
| `vbInteger` | 2 | a whole number in Integer range |
| `vbLong` | 3 | a larger whole number in Long range |
| `vbSingle` | 4 | never returned |
| `vbDouble` | 5 | any other number |
| `vbCurrency` | 6 | never returned |
| `vbDate` | 7 | a date |
| `vbString` | 8 | text |
| `vbObject` | 9 | an object reference, `Nothing` included |
| `vbError` | 10 | never returned |
| `vbBoolean` | 11 | `True` or `False` |
| `vbVariant` | 12 | only together with `vbArray` |
| `vbDataObject` | 13 | never returned |
| `vbDecimal` | 14 | never returned |
| `vbByte` | 17 | never returned |
| `vbArray` | 8192 | added to the type of the elements for an array |

**Comparing, dates and the rest**

| Constant | Value | Meaning |
|---|---|---|
| `vbBinaryCompare` | 0 | compare argument: case matters |
| `vbTextCompare` | 1 | compare argument: case ignored |
| `vbUseSystemDayOfWeek` | 0 | first day of the week: the default, Sunday |
| `vbSunday` | 1 | |
| `vbMonday` | 2 | |
| `vbTuesday` | 3 | |
| `vbWednesday` | 4 | |
| `vbThursday` | 5 | |
| `vbFriday` | 6 | |
| `vbSaturday` | 7 | |
| `vbUseSystem` | 0 | first week of the year: the default, the week of 1 January |
| `vbFirstJan1` | 1 | the week of 1 January |
| `vbFirstFourDays` | 2 | the first week with four days in the year |
| `vbFirstFullWeek` | 3 | the first full week |
| `vbGeneralDate` | 0 | defined for compatibility; no function uses it |
| `vbLongDate` | 1 | the same |
| `vbShortDate` | 2 | the same |
| `vbLongTime` | 3 | the same |
| `vbShortTime` | 4 | the same |
| `vbTrue` | -1 | |
| `vbFalse` | 0 | |
| `vbUseDefault` | -2 | |
| `vbBlack` | 0 | colours, as `RGB` makes them |
| `vbRed` | 255 | |
| `vbGreen` | 65280 | |
| `vbYellow` | 65535 | |
| `vbBlue` | 16711680 | |
| `vbMagenta` | 16711935 | |
| `vbCyan` | 16776960 | |
| `vbWhite` | 16777215 | |
| `vbObjectError` | -2147221504 | the base for error numbers of your own |

## Differences from Visual Basic

The rule of the language is: Visual Basic 5 for statements and procedures, VB.NET's syntax for the object-oriented parts Visual Basic 5 lacks. This chapter collects, in one place, what someone who knows one of the two will trip over. Each point is explained where its subject is treated.

### If you know Visual Basic 5 or 6

**Program structure**

- There is no project file and there are no `.frm` or `.cls` files. Script files are plain text, listed in the application definition. Classes are written `Class ... End Class` in any file; forms are `Page` blocks.
- Statements are allowed outside procedures and run when the application starts.
- All files are compiled before anything runs. `Option Explicit` errors, unknown types and misused members of typed objects are reported then, for every file.
- There is no `ModuleName.Procedure` qualifier. Public names are simply visible everywhere.

**Values**

- Numbers are double-precision while a calculation runs. The declared type matters only when a value is stored: `32767 + 1` does not overflow, and `TypeName` of a number reports `Integer`, `Long` or `Double` by its value.
- `Single` keeps 7 decimal digits; `Currency` is a double rounded to 4 decimals.
- Type characters (`%` `&` `!` `#` `@` `$`) are accepted and ignored: `Dim n%` is a Variant.
- Comparing text with a number converts the text; text that is not a number is error 13.
- `Null` passed to a built-in function is error 94, where Visual Basic returns `Null`.
- Text is Unicode. `Asc` and `Chr` use Unicode codes. There are no byte functions (`LenB`, `MidB`) and no fixed-length strings.
- Dates and numbers are read and written one way, whatever the computer's regional settings: month first or year first, `.` as the decimal point. Day and month names are English.

**Statements and procedures**

- `Debug.Print` does not pad numbers with spaces, and a comma writes a tab rather than moving to a print zone.
- `Str(0.5)` keeps the zero: `" 0.5"`.
- A `ByRef` argument whose declared type differs from the parameter's is passed as a converted copy; Visual Basic refuses the call.
- `Dim x As New Thing` creates the object at once, not on first use.
- `Name(a, b)` as a statement is accepted without `Call`.
- `Erl` does not exist; `Err.Line` gives the line of an error.

**Classes**

- A class is a `Class ... End Class` block with a `Sub New` constructor that takes arguments: `Set a = New Account("Ann")`. `Class_Initialize` still works.
- There is no `Class_Terminate`.
- Classes can inherit (`Inherits`, `Overridable`, `Overrides`, `MyBase`).
- `Implements` works by matching names: the class has a public member called `Area`, not `IShape_Area`.
- `WithEvents` variables are allowed at module level too.
- `Static` variables in a method are shared by all objects of the class.
- `Dictionary` is built in; no reference or `CreateObject` is needed. There is no `CreateObject` or `GetObject` at all.
- `For Each` does not work over objects of your own classes.

**Forms and controls**

- A form is a `Page` block; `Form_Load` is `Page_Load`, and it runs every time the page is shown. The caption of the window is `Title`.
- **Controls have no default property.** Write `txtName.Text = "Ann"` and `lblTotal.Caption = total`; `txtName = "Ann"` is an error.
- There are no control arrays, no `Load` and `Unload` statements, no `Me.Hide`. Pages are shown with `Show` and left with `Close`.
- Controls flow down the page, and `Row` and `Column` place them side by side. For places of your own choosing put them in a [`Layout`](#layout): there `X` and `Y` take the part of `Left` and `Top`, and `Width` and `Height` set the size, in pixels or percent.
- `MsgBox` and `InputBox` behave as in Visual Basic: the procedure waits for the answer. Storage calls wait in the same way, but the page stays usable while they do, so another event procedure can start before the first has finished.
- Files are reached through `Storage` objects, not `Open`, `Print #` and `Close`.

### If you know VB.NET

- **Arguments are passed `ByRef` unless you write `ByVal`.**
- **Objects are assigned with `Set`.** `a = New Account` is error 13.
- **`Integer` is 16 bits and `Long` is 32 bits**, as in Visual Basic 5. There is no `Short`, `Decimal`, `Char` or unsigned type.
- A function returns by assigning to its own name. There is no `Return`.
- A variable cannot be given a value on its `Dim` line, and there is no type inference.
- Properties are written as `Property Get`, `Property Let` and `Property Set` procedures.
- Errors are handled with `On Error`, not `Try ... Catch`. There is no `Throw`: use `Err.Raise`.
- Events are connected by name (`WithEvents` variable, procedure `variable_Event`), not with `Handles` or `AddHandler`.
- An interface is implemented by having members of the right names; there is no `Implements` clause on each member.
- Text and numbers have no methods: `Len(s)`, `UCase(s)`, `Mid(s, 2)`, not `s.Length`, `s.ToUpper()`, `s.Substring(1)`. There is no `Console`, `Math` or `String` class.
- There is no `AndAlso`, `OrElse`, `IsNot`, `+=`, `If(a, b, c)`, `Continue`, `Using`, `Exit While` or `End While` (`While` ends with `Wend`). `ElseIf` is one word.
- A statement continues on the next line only with a space and an underscore at the end of the line.
- Names cannot begin with an underscore.
- No overloading, `Shared` members, `Shadows`, generics, namespaces, `Imports`, structures, modules (`Module ... End Module`), delegates or lambdas.
- `Collection` counts from 1; arrays from 0 (or 1 with `Option Base 1`). `Dictionary` is the scripting-style one (`Exists`, `Keys`, `Items`), not the generic one.
- `Dim a(5)` has six elements, as in VB.NET; `ReDim Preserve` works as in VB.NET.
- What works as you expect: `Class`, `Inherits`, `MustInherit`, `MustOverride`, `Overridable`, `Overrides`, `MyBase`, `Me`, `Interface`, `Sub New` with `MyBase.New`, `Protected`, `Event` and `RaiseEvent`, `TypeOf ... Is`, `Optional` parameters with defaults, `ParamArray`, `Enum`.

### Not supported

Each of these is refused when the file is compiled, with the message shown. The application then does not start.

| Not supported | Example | Compile error | Use instead |
|---|---|---|---|
| User-defined types | `Type Point` | Type ... End Type is not supported yet | a `Class` with public fields |
| Fixed-length strings | `Dim code As String * 10` | A fixed-length string (String * n) is not supported yet | `String` |
| Giving a variable a value where it is declared (VB.NET) | `Dim count As Long = 5` | A variable cannot be given a value where it is declared; assign it on its own line | an assignment on the next line |
| Line numbers | `10 Debug.Print "x"` | Line numbers are not supported yet | labels |
| `GoSub` and `Return` | `GoSub Totals` | GoSub is not supported yet | a `Sub` |
| `Return` with a value (VB.NET) | `Return 5` | Return (GoSub) is not supported yet | assigning to the function's name, then `Exit Function` |
| `On ... GoTo`, `On ... GoSub` | `On n GoTo First, Second` | On ... GoTo / GoSub is not supported yet | `Select Case` |
| `Stop` | `Stop` | Stop is not supported yet |  |
| File statements | `Open "data.txt" For Input As #1` | Open is not supported yet (file statements) | `Storage`: `Storage.Disk1.Read(path)` |
|  | `Close #1` | Close is not supported yet (file statements) |  |
|  | `Kill "data.txt"` | Kill is not supported yet (file statements) | `Storage.Disk1.Delete path` |
| `Print` and `?` | `Print "x"` | Print is not supported; use Debug.Print | `Debug.Print` |
|  | `? "x"` | '?' is not supported; use Debug.Print |  |
| Other members of `Debug` | `Debug.Assert total > 0` | Debug.Assert is not supported; only Debug.Print is |  |
| The `Mid` statement | `Mid(s, 1, 1) = "x"` | The Mid statement is not supported; build the string with Left, Mid and Right | `Left`, `Mid` and `Right` as functions |
| `LSet`, `RSet` | `LSet a = b` | LSet is not supported yet |  |
| `Declare` (calling into DLLs) | `Declare Function GetTickCount Lib "kernel32" () As Long` | Declare is not supported yet | a plugin written in JavaScript |
| `Static` procedures | `Static Sub Count()` | Static procedures are not supported yet | `Static` variables |
| Functions returning a typed array | `Function Names() As String()`<br>`End Function` | A function returning a typed array is not supported yet | no return type: a Variant holds the array |
| `Try ... Catch` (VB.NET) | `Try` | Try ... Catch is not supported; use On Error | `On Error` |
| `Imports`, `Namespace` (VB.NET) | `Imports System` | Imports is not supported |  |
| `Structure` (VB.NET) | `Structure Point` | Structure is not supported; use a Class | a `Class` |
| Generics (VB.NET) | `Dim names As List(Of String)` | Generics (Of ...) are not supported | `Collection`, `Dictionary`, arrays |
| `AddHandler`, `AddressOf`, `Handles` (VB.NET) | `AddHandler btn.Click, AddressOf Clicked` | AddHandler is not supported; declare the variable WithEvents and name the procedure variable_Event | `WithEvents` and a procedure named `variable_Event` |
| `Shared`, `Overloads`, `Shadows` (VB.NET) | `Class Counter`<br>`    Public Shared Total As Long`<br>`End Class` | Shared members are not supported | a module-level variable; one procedure per name |
| Nested classes (VB.NET) | `Class Outer`<br>`    Class Inner`<br>`    End Class`<br>`End Class` | Nested classes are not supported | two classes |
| `Class_Terminate` | `Class Thing`<br>`    Private Sub Class_Terminate()`<br>`    End Sub`<br>`End Class` | Class_Terminate is not supported: objects are reclaimed by the garbage collector at no predictable moment | a method the owner calls when done |
| `Next` with several variables | `Dim i, j`<br>`For i = 1 To 2`<br>`    For j = 1 To 2`<br>`    Next j, i` | Next with several variables is not supported yet | one `Next` per loop |
| Compound assignment (VB.NET) | `total += 1` | Expected an expression but found '=' | `total = total + 1` |
| `AndAlso`, `OrElse` (VB.NET) | `ok = a AndAlso b` | Expected end of statement but found 'AndAlso' | nested `If` statements |
| Types of other Basics | `Dim price As Decimal` | Unknown type 'Decimal': there is no class, interface, enum or host type of that name | `Currency` or `Double` |
| Other `Option` statements | `Option Strict On` | Unknown option: Option Strict |  |
| Conditional compilation | `#If Debugging Then` | Expected a statement but found '#' |  |

Also not in the language, and reported as an unknown name (a compile error under `Option Explicit`, otherwise error 35 when the line runs): `CreateObject`, `GetObject`, `Shell`, `Environ`, `Command`, `Beep`, `SendKeys`, `Load`, `Unload`, `Dir`, `FileLen`, `EOF`, `LOF`, `FreeFile`, `Spc`, `Tab`, `IsError`, `CVErr`, `CDec`, `StrConv`, `LenB`, `FormatNumber`, `FormatCurrency`, `FormatPercent`, `FormatDateTime`, `Filter`, `Partition`, `QBColor` and the financial functions.

## Run-time error numbers

The numbers are Visual Basic's. *Description* is the text `Err.Description` starts with; the engine often adds detail after a colon (`Sub or Function not defined: Totl`).

| Number | Description | Raised when |
|---|---|---|
| 5 | Invalid procedure call or argument | An argument is outside what a built-in function accepts (`Mid("abc", 0)`, `Sqr(-1)`); a `Collection` key is not there; `Err.Raise 0`. |
| 6 | Overflow | A value does not fit the declared type of the variable it is stored in, or a result is too large for any number. |
| 7 | Out of memory | An array would have more than about 67 million elements. |
| 9 | Subscript out of range | An array index is outside the bounds; a dynamic array is used before `ReDim`; a `Collection` position does not exist. |
| 10 | This array is fixed or temporarily locked | `ReDim` of a fixed-size array reached through a parameter. |
| 11 | Division by zero | `/`, `\` or `Mod` with a zero divisor. |
| 13 | Type mismatch | A value cannot be converted to the type needed: text that is not a number, an object assigned without `Set`, an object of the wrong class. |
| 14 | Out of string space | A text would be too long. |
| 20 | Resume without error | `Resume` outside an error handler. |
| 28 | Out of stack space | Procedure calls nested about 500 deep, usually endless recursion. |
| 35 | Sub or Function not defined | A call to a procedure that does not exist, in a file without `Option Explicit`; calling a `Private` procedure of another file. |
| 51 | Internal error | A fault in the engine itself. Please report it. |
| 91 | Object variable not set | A member of `Nothing` is used. |
| 94 | Invalid use of Null | `Null` is stored in a typed variable or passed to a built-in function that needs a value. |
| 424 | Object required | A member of something that is not an object is used; `Set` is given a value that is not an object. |
| 429 | Object cannot be created | A page or control could not be created for a `Page` or `Control` block. |
| 438 | Object doesn't support this property or method | The object has no such member, or the member is not accessible from there; an object is used where a plain value is needed. |
| 440 | Automation error | An object of the application (storage, page, control, setting) refused what was asked. `Err.Description` is the object's own message, not this text. |
| 446 | Object doesn't support named arguments | Named arguments in a call to an object of the application. |
| 448 | Named argument not found | A named argument the procedure does not have. |
| 449 | Argument not optional | A required argument is missing; an event procedure declares more parameters than its event has. |
| 450 | Wrong number of arguments | Too many arguments; an event procedure declares fewer parameters than its event has. |
| 457 | This key is already associated with an element of this collection | A duplicate key in a `Collection` or `Dictionary`. |
| 459 | Object or class does not support the set of events | A `WithEvents` variable with event procedures is given an object that raises no events. |
| 1001 | Step limit exceeded | The command-line runner was given `--max-steps` and the script ran longer. Cannot be handled. |
| 32811 | Element not found | `Dictionary.Remove` of a key that is not there. |

`Err.Raise` can raise any other number. Numbers that have a standard text in Visual Basic (53 "File not found", 70 "Permission denied" and so on) get that text; all others get "Application-defined or object-defined error" unless a description is given.

How an error is shown when nothing handles it:

| Where | What the user sees |
|---|---|
| In an event procedure | The error page, with the description, what was going on, the script file and line, and the number. |
| In module-level code or `Sub Main` | The application does not start; the start-up screen shows the same details. |
| In a file that does not compile | The application does not start; the errors of the file are listed with their lines. |
| With the command-line runner | `file:line:column: runtime error N: description`, then the chain of calls. |
