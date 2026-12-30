# BasicScript: engine specification (phase 3, core language)

This is the working specification for the BASIC scripting engine. It fixes what phase 3 builds, how the engine is structured, and where it deliberately differs from Visual Basic 5. Where this document is silent, VB5 behaviour is the reference.

Phase 4 adds classes, inheritance, interfaces, events, `Collection` and error handling (`On Error`). Phase 5 connects the engine to a host that puts script classes on screen and adds `Page` / `Control` blocks. The engine must be built so those are additions, not rewrites.

## 1. Shape of the engine

- A stand-alone library in `engine/`. Plain browser scripts (no build step, no dependencies, no DOM, no AngularJS, no dependency on `core/`), each an IIFE that attaches to `globalThis.BasicScript`. The same files run under Node for tests.
- Pipeline: **lexer -> parser (AST) -> compiler (instructions) -> virtual machine**.
- **The VM is an explicit instruction loop with its own frame stack.** A BASIC procedure call pushes a frame; it does not recurse in JavaScript. Expressions compile to instructions as well, so a call in the middle of an expression is just another frame.
- **It can pause anywhere.** When a host call returns a promise, the VM suspends, the driver awaits the promise, and the VM resumes with the result, including in the middle of an expression.
- **It shares the thread.** The driver runs the VM in time slices (`sliceMs`, default 12 ms) and yields to the event loop between slices, so a long loop does not freeze the page. `abort()` stops a running program at the next slice or suspension; a `signal` given to `run()` or `call()` stops that one alone, in the same way. `maxSteps` (default unlimited) stops a runaway script with a runtime error.
- Every statement records script name, line and column. Runtime errors carry them, plus the BASIC call stack.
- Must leave room for phase 4 without restructuring: `GoTo` and labels, `On Error GoTo`, `On Error Resume Next`, `Resume`, objects with `Me`, and later a debugger (break, step). With a flat instruction list per procedure these are jumps and handler tables.

### Files

| File | Content |
|---|---|
| `engine/basic.js` | Namespace, error classes, value model and conversions |
| `engine/lexer.js` | Tokens |
| `engine/parser.js` | AST |
| `engine/compiler.js` | AST to instructions, link-time checks |
| `engine/vm.js` | Virtual machine and `Runtime` |
| `engine/builtins.js` | Built-in functions and constants |
| `bin/basic.js` | Command line runner: `node bin/basic.js file.bas` |
| `tests/*.test.js` | Unit tests (node:test) |
| `tests/conformance/**` | Conformance programs, section 11 |

Splitting a file further is fine; keep load order documented at the top of `basic.js`.

### JavaScript API

```js
var program = BasicScript.compile(source, { name: 'Main.bas' });   // throws BasicScript.CompileError

var runtime = new BasicScript.Runtime({
  globals: { Storage: hostObject },          // names visible to scripts; looked up without regard to case
  resolveGlobal: function (name) {},         // optional fallback; return BasicScript.noSuchMember if unknown
  host: {
    print: function (line) {},               // one call per completed output line
    msgBox: function (prompt, buttons, title) {},      // returns a VB result code, or a promise of one
    inputBox: function (prompt, title, defaultText) {} // returns text, or a promise of it
  },
  sliceMs: 12, maxSteps: Infinity, maxCallDepth: 500
});

runtime.load(program);                 // more than one program (module) may be loaded
await runtime.run();                   // links, then runs the module-level code of modules not yet run, in load order
await runtime.call('Main', [args]);    // calls a public Sub or Function; resolves to its result as a JS value
runtime.has('Main');                   // is there a public procedure of that name?
runtime.setGlobal(name, value);
runtime.abort();
```

- `BasicScript.CompileError`: `message`, `script`, `line`, `column`, and `errors` (all problems found, each `{ message, script, line, column }`). Raised by `compile` for syntax errors and by linking for link-time errors.
- `BasicScript.RuntimeError`: `number` (VB error number), `message`, `script`, `line`, `column`, `basicStack` (`[{ procedure, script, line }]`, innermost first), and `cause` when a host call threw.
- Several `call`s may be in flight at once (an event handler can fire while another procedure is waiting on a dialog). Each has its own frame stack; module-level variables are shared.
- `BasicScript.reservedNames`: every keyword and built-in name, so a host can refuse global names that would be unreachable.

## 2. Source text

- Keywords and identifiers ignore case. Identifiers: a letter, then letters, digits, underscores; at most 255 characters. A trailing type character (`$ % & ! # @`) is accepted and ignored, so `Left$` is `Left`.
- One statement per line; `:` separates statements on a line; a line ending in space-underscore continues on the next.
- Comments: `'` to end of line, or a `Rem` statement.
- Literals: `123`, `1.5`, `.5`, `1E3`, `1.5E-3`, `&HFF`, `&O17`, `"text with ""quotes"""`, `#2026-12-14#`, `#12/14/2026#`, `#12/14/2026 3:30:00 PM#`, `True`, `False`, `Nothing`, `Empty`, `Null`.
- Line labels and line numbers are not supported in phase 3.

## 3. Values and types

Runtime values: number, string, Boolean, date, array, object reference (host object, or `Nothing`), `Empty`, `Null`.

**Numbers are IEEE doubles at run time. A declared type constrains the variable, not intermediate results.** (Deviation: VB tracks a subtype per value and overflows on `32767 + 1`; this engine does not.)

| Declared type | On assignment |
|---|---|
| `Byte` | round half to even; must be 0..255, else error 6 |
| `Integer` | round half to even; must be -32768..32767, else error 6 |
| `Long` | round half to even; must be -2147483648..2147483647, else error 6 |
| `Single` | rounded to 7 significant decimal digits |
| `Double` | as is |
| `Currency` | rounded half to even to 4 decimals |
| `Boolean` | zero is False, anything else True |
| `String` | converted with the rules of `CStr` |
| `Date` | converted with the rules of `CDate` |
| `Object` | must be an object reference or Nothing, else error 13 |
| `Variant` (or no type) | anything |

- Default values: numbers 0, `String` "", `Boolean` False, `Date` 30 Dec 1899 00:00, `Object` Nothing, `Variant` Empty.
- `True` converts to the number -1, `False` to 0. `Empty` acts as 0 or "" as needed. Using `Null` where a value is required is error 94; `Null` propagates through arithmetic and comparison; a `Null` condition counts as False.
- Dates are held as an OLE date (days since 30 Dec 1899, fraction is time of day), local time. Date plus a number is a date.
- String to number (implicit, and `CDbl` etc.): surrounding spaces allowed; optional sign; digits with optional decimal point and exponent; or `&H` / `&O` forms. Anything else, including "", is error 13.
- Number to string (`CStr`, `&`, printing): integers print in full up to 15 digits; otherwise 15 significant digits with trailing zeros removed. Fixed notation when the decimal exponent is from -5 to 14, otherwise `d.dddE+nn` with at least two exponent digits. Examples: `0.5`, `-0.5`, `100000`, `0.1` plus `0.2` gives `0.3`, `1E+20`, `1.5E-10`.
- Booleans print `True` / `False`. Dates print as `m/d/yyyy`, with ` h:mm:ss AM|PM` appended when the time is not midnight, and time only when the date part is zero.
- `TypeName` of a number: `Integer` if whole and in Integer range, `Long` if whole and in Long range, else `Double`. (Deviation.)
- Object references are assigned with `Set`. Assigning an object reference without `Set` is error 13; using `Set` with a value that is not an object reference (or Nothing) is error 424.

### Arrays
- `Dim a(5)` has elements 0..5 (`Option Base 1` makes that 1..5). `Dim a(1 To 5, 0 To 2)`. Up to 60 dimensions need not be supported; 3 is enough, more is fine.
- `Dim a() As String` then `ReDim a(n)`; `ReDim Preserve` may change only the last dimension's upper bound. `Erase`.
- `LBound(a [, dim])`, `UBound(a [, dim])`. A subscript out of range is error 9. Using an unallocated dynamic array is error 9.
- Arrays are values: assigning an array to a Variant or to a dynamic array variable copies it. Passing ByRef does not copy.
- `Array(...)` returns a Variant array whose lower bound follows `Option Base`. `Split` always returns a 0-based array.

## 4. Operators

Precedence, highest first: `^`; unary `-` `+`; `*` `/`; `\`; `Mod`; `+` `-`; `&`; comparison (`=` `<>` `<` `>` `<=` `>=` `Like` `Is`); `Not`; `And`; `Or`; `Xor`; `Eqv`; `Imp`. Binary operators associate left to right. So `-2 ^ 2` is -4 and `Not a = b` is `Not (a = b)`.

- `/` is floating division. `\` and `Mod` round both operands half to even first, then divide; the result truncates toward zero and `Mod` takes the sign of the dividend. Division by zero in any of the three is error 11.
- `^`: a negative base with a non-whole exponent is error 5.
- `+`: two strings concatenate. A string with a number adds if the string is numeric, else error 13. A date plus a number is a date.
- `&`: converts both sides to strings and concatenates; `Null` counts as "", except that `Null & Null` is `Null` (as in VB).
- Comparison: two strings compare as strings (binary, so case-sensitive, unless `Option Compare Text`). Otherwise a string is first converted to the type of the value it faces: facing a number, by the string-to-number rule; facing a date, as by `CDate`; facing a Boolean, as by `CBool` (so `"True" = True` and `"2.5" = True` are both True). A string that does not convert is error 13. The two sides then compare as numbers. (Deviation: VB's Variant comparison rules are more involved.) `Empty` compares as 0 or "".
- `Like`: `?` one character, `*` any run, `#` one digit, `[abc]`, `[a-z]`, `[!abc]`.
- `Is`: object identity; both sides must be object references or Nothing.
- `Not And Or Xor Eqv Imp`: when every operand is Boolean the result is Boolean. Otherwise operands are rounded to Long and combined bit by bit (`Not 5` is -6). **Both operands are always evaluated**; there is no short-circuit.

## 5. Declarations

- `Dim x`, `Dim x As Integer, y As String`, `Dim a, b As Integer` (only `b` is Integer; `a` is Variant).
- `Const Pi = 3.14159`, `Const Max As Integer = 10`; the value is a constant expression (literals, other constants, operators, and built-in functions are enough).
- `Static n As Long` inside a procedure keeps its value between calls.
- Module level: `Dim` / `Private` (this module only), `Public` (all modules). Procedures are `Public` unless marked `Private`. The same public name in two modules is a link-time error.
- A variable declared anywhere in a procedure is visible in the whole procedure. Declaring a name twice in one scope is a compile error.
- `Option Explicit`: every name must be declared. Checked **at link time** (before anything runs), reported with line and column. A name is known if it is a local, a parameter, a module-level or public declaration, a procedure, a built-in, or a host global.
- Without `Option Explicit`, an unknown name used as a value becomes a Variant variable of the procedure (or of the module, in module-level code). Calling an unknown procedure is error 35.
- `Option Base 0|1`, `Option Compare Binary|Text`.
- Name lookup order: procedure locals and parameters; the module; public names of other modules; built-ins; host globals.

## 6. Statements

- Assignment: `x = expr`, `Let x = expr`, `Set obj = expr`, to variables, array elements and members of objects.
- `If c Then ... ElseIf c Then ... Else ... End If`, and the single-line form `If c Then stmt [: stmt] [Else stmt [: stmt]]`.
- `Select Case e` with `Case 1, 2`, `Case 3 To 5`, `Case Is >= 6`, mixed lists, `Case Else`. The test expression is evaluated once; the first matching case runs.
- `For i = a To b [Step s] ... Next [i]`. Limit and step are evaluated once. A loop variable left running ends one step past the limit. `Next i, j` is not required.
- `For Each item In collection ... Next [item]` over arrays and host collections.
- `Do [While c | Until c] ... Loop`, `Do ... Loop [While c | Until c]`, `While c ... Wend`.
- `Exit For`, `Exit Do`, `Exit Sub`, `Exit Function`.
- `With obj ... End With` with `.Member` inside; may nest.
- Calls: `Name a, b`, `Call Name(a, b)`, `obj.Method a, b`. A function may be called as a statement; its result is dropped.
- `Debug.Print` (section 9), `DoEvents` (yields to the event loop), `End` (stops the program normally), `Randomize [seed]`.
- Module-level statements are allowed and run in order when the module is run (as in VBScript). (Deviation: VB5 allows only declarations at module level.)

Not supported yet; each must be a clear compile error naming the feature, never a confusing parse failure: `Class`, `Inherits`, `Interface`, `Implements`, `Property`, `Event`, `RaiseEvent`, `WithEvents`, `New`, `On Error`, `Resume`, `GoTo`, `GoSub`, `Type ... End Type`, `Enum`, `Declare`, `Open` / `Close` / `Print #` and the other file statements, `Page` and `Control` blocks.

## 7. Procedures

- `Sub Name(params) ... End Sub`, `Function Name(params) [As Type] ... End Function`. A function returns the value assigned to its own name; used without parentheses inside the function, the name is that return variable, and with an argument list it is a recursive call.
- Parameters: `[Optional] [ByVal | ByRef] name[()] [As Type] [= default]`, and a final `ParamArray name()`. **ByRef is the default.**
- A ByRef parameter aliases the caller's storage when the argument is a variable or an array element. An expression, a literal, a member of an object, or a variable wrapped in its own parentheses is passed as a temporary.
- A ByRef parameter with no type (or `As Variant`) aliases any variable or array element, whatever its declared type; values assigned through it follow the declared-type rule of that variable (rounding, error 6, error 13). This is VB5 behaviour.
- When the parameter and the argument both have a declared type and the two differ (an `Integer` variable to a `Long` parameter), a converted copy is passed and nothing is written back. (Deviation: VB rejects this at compile time.)
- `Optional` parameters take their default, or the type's default value; `IsMissing(p)` is True for an omitted Variant parameter with no default.
- Named arguments: `Name count:=3, text:="x"`.
- Too many arguments is error 450; a missing required argument is error 449.
- Procedures may be used before the line that defines them. Call depth beyond `maxCallDepth` is error 28.
- As a statement, `Name (a), b` and `Name(a)` pass `a` by value (the parentheses belong to the argument).
- `name(args)` in an expression is resolved at run time: an array element if `name` is an array, otherwise a call.

## 8. Built-in library

All names ignore case. A user procedure of the same name takes precedence in its scope.

- **Strings**: `Len`, `Left`, `Right`, `Mid` (function), `InStr([start,] s, find [, compare])`, `InStrRev`, `UCase`, `LCase`, `Trim`, `LTrim`, `RTrim`, `Space`, `String(n, char)`, `Replace`, `Split`, `Join`, `StrComp`, `StrReverse`, `Asc`, `Chr`, `Val`, `Str`, `Hex`, `Oct`, `Format` (see below).
- **Maths**: `Abs`, `Sgn`, `Int` (floor), `Fix` (truncate), `Sqr`, `Sin`, `Cos`, `Tan`, `Atn`, `Exp`, `Log`, `Round(x [, digits])` (half to even), `Rnd`, `Randomize`.
- **Conversion**: `CBool`, `CByte`, `CInt`, `CLng`, `CSng`, `CDbl`, `CCur`, `CStr`, `CDate`, `CVar`.
- **Inspection**: `IsNumeric`, `IsDate`, `IsEmpty`, `IsNull`, `IsArray`, `IsObject`, `IsMissing`, `TypeName`, `VarType`.
- **Dates**: `Now`, `Date`, `Time`, `Timer`, `Year`, `Month`, `Day`, `Hour`, `Minute`, `Second`, `Weekday`, `DateSerial`, `TimeSerial`, `DateValue`, `TimeValue`, `DateAdd`, `DateDiff`, `DatePart`, `MonthName`, `WeekdayName`.
- **Other**: `IIf` (both branches evaluated), `Choose`, `Switch`, `Array`, `LBound`, `UBound`, `RGB`, `MsgBox`, `InputBox`.
- **Constants**: `vbCrLf`, `vbCr`, `vbLf`, `vbTab`, `vbNullString`, `vbNewLine`; the `MsgBox` button, icon and result constants (`vbOKOnly` ... `vbNo`); the `VarType` constants; `vbBinaryCompare`, `vbTextCompare`; the day and date constants used by the date functions.

Notes:
- `Str(n)` is `CStr(n)` with a leading space when `n` is not negative. (Deviation: VB's `Str` also drops a leading zero.)
- `Val` reads the longest numeric prefix, ignoring spaces, and gives 0 if there is none.
- `Mid(s, start [, length])`: `start` is 1-based; `start` below 1 is error 5.
- `Format(value, pattern)`: numeric patterns made of `0`, `#`, `.`, `,`, `%`, and date patterns made of `yyyy yy mmmm mmm mm m dddd ddd dd d hh h nn n ss s AM/PM`; named formats `General Number`, `Fixed`, `Standard`, `Percent`, `Currency`, `Short Date`, `Long Date`, `Short Time`, `Long Time`, `Yes/No`, `True/False`. Other patterns may raise error 5.
- `Rnd` must be seedable so tests can be repeatable: `Randomize n` followed by the same calls gives the same sequence.
- `MsgBox` and `InputBox` delegate to `host.msgBox` / `host.inputBox`. Without a host function, `MsgBox` prints its prompt and returns `vbOK`; `InputBox` returns its default text.
- `Now`, `Date`, `Time` and `Timer` read the clock through `host.now()` when the host provides it (returns a JS Date), so tests can fix the time.

## 9. Output

`Debug.Print` writes to `host.print`, one call per finished line. A `run()` or `call()` given `{ run }` prints into a line of its own, and `host.print` gets that value as a second argument.
- Items separated by `;` are joined with nothing between them; items separated by `,` are joined with a tab.
- A trailing `;` or `,` keeps the line open for the next `Debug.Print`. An open line is flushed when the program ends.
- Each item is converted as by `CStr`; `Null` prints as `Null`, `Empty` as nothing. (Deviation: VB pads numbers with spaces and uses 14-column print zones.)
- `Debug.Print` alone prints an empty line.

## 10. Host objects

The host passes JavaScript values in through `globals`. Rules for crossing the boundary:

| JavaScript to BASIC | | BASIC to JavaScript | |
|---|---|---|---|
| number, string, boolean | same | number, string, Boolean | same |
| `undefined` | `Empty` | `Empty` | `undefined` |
| `null` | `Nothing` | `Nothing`, `Null` | `null` |
| `Date` | date | date | `Date` |
| array | 0-based Variant array, elements converted | array | JS array (nested for more dimensions) |
| promise | awaited, then converted | | |
| any other object, function | object reference | object reference | the same object |

- **Members** are found without regard to case: an exact match first, then a case-insensitive one along the prototype chain, stopping before `Object.prototype` and `Function.prototype`. Names that start with `_`, and `constructor`, `prototype`, `__proto__`, are never visible. A missing member is error 438.
- Reading a member whose value is a function **calls it** with no arguments (VB does not distinguish `obj.Count` from `obj.Count()`). With an argument list it is called with those arguments, `this` being the object.
- `obj.Member(args)` where the member is not a function: index it if it is an array; otherwise use the call hook below; otherwise error 438.
- Assigning to a member (`obj.Text = "x"`, `Set obj.Owner = other`) sets the JavaScript property. The member must already exist, else error 438.
- A global that is a JavaScript function can be called like a procedure.
- `For Each` works over arrays, and over host objects that are iterable or provide the enumerate hook.
- An exception thrown by host code becomes a `RuntimeError` with number 440, the host's message, and the original exception as `cause`.
- Every value obtained from the host is awaited if it is a promise.

**Hooks.** A host object may define these symbol-keyed methods to control how scripts see it:

| Symbol | Called for | Contract |
|---|---|---|
| `BasicScript.hostGet` | `obj.Name`, `obj.Name(args)` | `(name, args or undefined)`; return the value, or `BasicScript.noSuchMember` to fall back to normal lookup |
| `BasicScript.hostSet` | `obj.Name = v`, `Set obj.Name = v` | `(name, value)`; return `true` if handled, otherwise normal lookup applies |
| `BasicScript.hostCall` | `obj(args)` (default member) | `(args)`; return the value |
| `BasicScript.hostLet` | `obj(args) = v` | `(args, value)` |
| `BasicScript.hostEnumerate` | `For Each x In obj` | `()`; return an iterable |

Any hook may return a promise.

## 11. Tests

- Unit tests with `node:test` in `tests/*.test.js`: lexer, parser (including every "not supported yet" message), conversions, each operator, each built-in, the VM (suspension on host promises mid-expression, time slicing, abort, `maxSteps`, call depth, concurrent calls), host interop and hooks, error positions and stacks.
- Conformance programs: `tests/conformance/<area>/<name>.bas`, each with
  - `<name>.out`: the exact text the program prints (lines joined with `\n`, ending with `\n` if anything was printed);
  - optionally `<name>.err`: one line, when the program must fail: `runtime <number>` or `compile`, optionally followed by ` line <n>` (for example `runtime 11 line 3`, `compile line 2`, `runtime 9`). No square brackets in the file. `.out` then holds what was printed before the failure.
  - The runner (`tests/conformance.test.js`) runs every program it finds, with a fixed clock, and reports each as its own test.
- A benchmark in the test suite: `For i = 1 To 1000000 : total = total + i * 2 : Next` should finish in under one second on the development machine; report the measured figure.

## 12. VB error numbers used

5 Invalid procedure call or argument; 6 Overflow; 9 Subscript out of range; 11 Division by zero; 13 Type mismatch; 28 Out of stack space; 35 Sub or Function not defined; 91 Object variable not set; 94 Invalid use of Null; 424 Object required; 438 Object doesn't support this property or method; 440 Automation error (host exception); 449 Argument not optional; 450 Wrong number of arguments.

Using a member of `Nothing` is error 91. Using a member of a non-object is error 424.

## 13. Status

Phase 3 is built to this specification. `docs/specs/basic-notes.md` records how the engine reads each point the specification leaves open, the extra error numbers it uses (7, 10, 14, 448, 1001), and where phases 4 and 5 attach.

## 14. Deviations from VB5, in one place

1. Numbers are doubles at run time; declared types constrain variables only (section 3).
2. `TypeName` / `VarType` of numbers are inferred from the value.
3. `Single` keeps 7 significant decimal digits rather than binary single precision.
4. Mixed string/number comparison requires a numeric string (section 4).
5. A ByRef argument whose declared type differs from a typed parameter's is passed as a converted copy (section 7). Untyped parameters alias, as in VB.
6. `Debug.Print` does not pad numbers or use print zones (section 9).
7. `Str` keeps a leading zero.
8. Module-level statements are allowed and run in order.
9. `Option Explicit` is enforced at link time, across host globals too.
10. `Replace`, `Split`, `Join`, `InStrRev`, `StrReverse`, `Round`, `MonthName`, `WeekdayName` come from VB6 and are included.
