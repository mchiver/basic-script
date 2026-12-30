# BasicScript engine: implementation notes

Notes from building the engine. Sections 1 to 8 were written for phase 3 (the core language, `docs/specs/basic-spec.md`) and are kept as they were, except that the file table and the load order in section 1 describe the engine as it is now. Section 9 onwards is phase 4 (objects and error handling, `docs/specs/basic-spec-objects.md`). They cover what is there, how the specifications were read where they left room, what is not done, and what the next step should know.

## 1. What was built

| Path | Content |
|---|---|
| `engine/basic.js` | Namespace, `CompileError`, `RuntimeError`, `AbortError`, value model (`Null`, `Missing`, `DateValue`, `BArray`, `Ref`), conversions, number and date formatting and parsing, all operators (`BasicScript.ops`) |
| `engine/lexer.js` | `BasicScript.lex`, the keyword list |
| `engine/parser.js` | `BasicScript.parse`: syntax tree, error recovery, the "not supported yet" messages |
| `engine/builtins.js` | Built-in functions and constants, `Format`, `BasicScript.reservedNames` |
| `engine/classes.js` | (phase 4) Classes, interfaces and enums at link time: members, inheritance, overriding, `Implements`, handlers of `WithEvents` variables |
| `engine/compiler.js` | `BasicScript.compile`, the linker, code generation, the instruction set (`BasicScript.OP`) |
| `engine/host.js` | Everything that touches host values: conversion both ways, member lookup, the hooks, error 440 |
| `engine/objects.js` | (phase 4) Objects at run time: frames and argument binding, instances, `Collection`, `Dictionary`, `Err`, events, host base objects |
| `engine/vm.js` | The instruction loop (`execute`) and `BasicScript.Runtime` |
| `bin/basic.js` | `node bin/basic.js [--call Name] [--max-steps N] file.bas [more.bas ...]` |
| `tests/*.test.js` | Unit tests; `conformance.test.js` runs every `.bas` under `tests/conformance/` |
| `tests/conformance/core/` | 78 conformance programs written with the engine |
| `tests/conformance/independent/` | The programs written from the specification alone by the second helper (544 at the time of writing) |

**Load order** (also at the top of `basic.js` and in `index.js`, which the tests and `bin/basic.js` load the engine through; a test checks that the two agree and that `engine/` holds no other file). `host.js`, `classes.js` and `objects.js` are the files beyond the specification's table:

```html
<script src="engine/basic.js"></script>
<script src="engine/lexer.js"></script>
<script src="engine/parser.js"></script>
<script src="engine/builtins.js"></script>
<script src="engine/classes.js"></script>
<script src="engine/compiler.js"></script>
<script src="engine/host.js"></script>
<script src="engine/objects.js"></script>
<script src="engine/vm.js"></script>
```

The files use nothing from Node or the DOM (there is a test that loads them into an empty `vm` context). They need an ES2020 engine (Unicode property escapes in the lexer, `BigInt` for formatting very large numbers).

## 2. Measured

- **Benchmark** (`For i = 1 To 1000000 : total = total + i * 2 : Next`): 120 to 160 ms on the development machine (best of three inside the test suite; a cold first run is about 200 ms). The limit in the specification is one second.
- Where the time goes: about 10 ns per instruction for dispatch on this machine, and boxing of doubles once `total` leaves the 32-bit integer range. The common `For ... Next` with a constant step is one instruction per iteration (`FORNEXT`).
- **Tests**: 901 in `npm run test:basic` (278 unit tests, 622 conformance programs and the runner's own check), about 3 seconds. All pass. The engine was also run in headless Chromium (time slicing through `MessageChannel`, a `MsgBox` promise, `document` as a host object).
- A mutation test (`robustness.test.js`) damages the conformance programs at random and checks that each still ends in a `CompileError` or a positioned `RuntimeError`. Run by hand over a million mutants, it found no other exception and no hang.

## 3. How the engine is put together

- `BasicScript.compile` parses and then does a trial link of the module on its own, so it reports syntax errors and everything that is certain without the other modules (duplicate declarations, `Exit` outside its block, assignment to a constant, and so on). What depends on other modules or on host globals (`Option Explicit`, unresolved names, constants from elsewhere) is reported by linking, which happens in `run()` and `call()`. Instructions are generated at link time, because only then is it known whether a name is a variable, a procedure of another module, a built-in or a host global.
- One flat instruction list per procedure and per module body: parallel arrays `ops`, `a`, `b`, `lines`, `cols`. Control flow is jumps. Every statement starts with a `STMT` instruction; that is where steps are counted, the clock is looked at every 1024 statements, and where a debugger would break.
- `execute(runtime, thread)` runs a thread until it finishes, fails, meets a promise, or uses up its slice. A thread is one `run()` of a module or one `call()`: its own frames and operand stack. The Runtime pumps threads, awaits promises, and yields with `setImmediate` (Node), a `MessageChannel` (browsers) or `setTimeout`.
- A declared array variable owns one `BArray` for life; `ReDim`, `Erase` and whole-array assignment change it in place. That is what makes "passing ByRef does not copy" and `ReDim` inside a callee work. Copies are made where a value is stored (assignment to a Variant, ByVal, an argument in parentheses).
- A ByRef parameter holds a `Ref` (array, index, declared type of the storage). Stores through an untyped parameter convert to the type of the storage it aliases.

## 4. Points where the specification had to be interpreted

Language:

1. **Implicit variables at module level.** A name that module-level code uses without declaring it becomes a variable of the module, and the module's procedures see it too (as in VBScript). A name first used inside a procedure is local to that procedure. This is decided when linking, not by the order in which code runs.
2. **Array bounds in `Dim` must be constant expressions** (VB5). `Dim a(n)` with a variable `n` is a compile error; `ReDim` takes any expression. `ReDim` of a name that is declared nowhere declares it (VB5), also under `Option Explicit`.
3. **Type characters are ignored**, as the specification says, so `Dim n%` is a Variant. `&` straight after a name or number is read as concatenation when an operand follows it directly (`a&b`, `a&"x"`) and as a type character otherwise (`a& + 1`).
4. **Hex and octal literals** follow VB: `&H8000` to `&HFFFF` are negative 16-bit values (`&HFFFF` is -1), `&HFFFF&` is 65535.
5. **A name followed by a colon at the start of a line is a label** (VB), hence a compile error in phase 3. `Init: Run` at the start of a line is therefore refused rather than read as two calls; the message says so.
6. **Calls.** `Name(a, b)` as a statement is accepted as a call with two arguments (VB would want `Call`). A Sub used in an expression yields Empty. A function without parameters followed by `(i)` is a call with one argument too many (error 450); write `F()(i)` to index its result.
7. **Argument count errors** are detected while compiling but raised at run time (450, 449, and 448 for an unknown named argument), as the specification gives them VB error numbers. The same goes for built-ins. Named arguments work for BASIC procedures and for `MsgBox` and `InputBox`; for other built-ins and for host calls they are a compile error.
8. **ByRef, after the ruling.** An untyped variable or Variant element passed to a typed ByRef parameter is aliased (the copy rule needs two declared types). What the variable holds is converted to the parameter's type on entry, so `v = "7"` passed to `ByRef n As Integer` leaves `v` as the Integer 7 even if the procedure never assigns; a value that does not convert is error 13 or 6 at the call. ParamArray elements are passed by value.
9. **`Set` to a variable declared with a non-object type** is a compile error. `For Each` needs a Variant or Object variable (compile error otherwise).
10. **Null in built-ins** is error 94 ("where a value is required"), not propagated as VB does for `Len(Null)` and friends. Exceptions: `IsNull`, `Format(Null)` (empty string), `StrComp`, `Hex`, `Oct` (Null).
11. **An object where a plain value is needed** is error 438 (91 for Nothing), as in VB where there is no default property; an array is error 13. Indexing something that is neither an array nor an object is error 13.
12. **`Format`** rounds half away from zero (VB); `Round`, `CInt` and the typed assignments round half to even. Half-way cases are judged on 15 significant decimal digits, so `Round(2.675, 2)` is 2.68. Beyond the specification, `Format` has pattern sections (`pos;neg;zero`), scaling commas, `E+00`, quoted and escaped literals, `Scientific`, `Medium Date`, `Medium Time`, `On/Off`, `General Date`, and the text patterns `@ & < > !`.
13. **Dates.** `CDate` and date literals read `m/d/y`, `y-m-d`, month names, ISO with `T`, and times with or without AM/PM. Two-digit years 00 to 29 are 20xx. Day-first numeric dates are not guessed. Valid dates run from year 100 to 9999 (error 6 outside).
14. **`Debug`** only has `Print`. Plain `Print` and `?` are compile errors that point to `Debug.Print`.
15. **`End`** ends everything in flight: every pending `run()` and `call()` resolves with `undefined`, and modules of the same `run()` that have not started do not run. The Runtime can be used again afterwards.
16. **Open print line.** It is flushed when nothing is running any more: at the end of a `run()` (so a line may continue from one module into the next) and at the end of a `call()`, also when these fail.

Unsupported features (section 6): each gives one error on its own line; a block (`Class`, `Interface`, `Property`, `Type`, `Enum`, `Page`, `Control`) is skipped whole so its body causes no further errors. `Page` and `Control` are not reserved words: only `Page Name` alone on a line (or followed by `Inherits`) is read as a block, so the facility global `Page` stays usable. `Open`, `Close`, `Print` are refused as statements; `Write #`, `Input #`, `Line Input`, `Get #`, `Put #`, `Seek #`, `Lock #`, `Unlock #` by their shape. `Kill`, `MkDir`, `RmDir`, `ChDir`, `ChDrive`, `FileCopy` are ordinary names: refused at link time as file statements unless a procedure or a host global of that name exists. Also refused by name: `Me`, `TypeOf`, `AddressOf`, `LSet`, `RSet`, `Friend`, `Static` procedures, `String * n`, the `Mid` statement, `Next i, j`, line numbers. An unknown type name in `As` is a compile error that mentions classes and interfaces; phase 4 and 5 will have to resolve such names instead (`Dim d As Storage`).

Runtime API:

17. **`abort()`** rejects every pending `run()` and `call()` with `BasicScript.AbortError` (not a `RuntimeError`). Waiting code stops at once; executing code at its next look at the clock (every 1024 statements). New calls are allowed afterwards.
18. **`maxSteps`** counts statements, separately for each `run()` of a module and each `call()`. Exceeding it is a `RuntimeError` with number 1001 (`BasicScript.ERR_STEP_LIMIT`); phase 4 must make sure `On Error` cannot catch it.
19. **`call()`** links pending modules but does not run their module-level code; it starts executing synchronously and returns a promise in every case. Calling a private or unknown procedure rejects with error 35. Arguments are matched by position; too few or too many reject with 449 or 450.
20. **A failed link** (in `run()` or `call()`) drops the modules that were being linked; the Runtime stays as it was. `runtime.link()` is public for hosts that want the link errors before running anything. `has()` also sees modules that are loaded but not yet linked.
21. **Late binding.** Without `Option Explicit`, a call to a name that is unknown at link time is looked up when it is reached: among public procedures (also of modules loaded later), then host globals; otherwise error 35. With `Option Explicit` every name must resolve at link time, so globals have to be registered (or answered by `resolveGlobal`) before `run()`. `resolveGlobal` is called at link time for each otherwise unknown name and again at each use; it should be cheap and free of side effects.
22. **Extra error numbers** beyond section 12: 7 (array too large, more than 2^26 elements), 10 (`ReDim` of a fixed array reached through a parameter), 14 (string too long), 448, 51 (an exception inside the engine itself, with `cause`; should not happen), 1001.
23. **Module-level frames** appear in `basicStack` with the procedure name `(module)`.
24. **`host.now()`** is used by `Now`, `Date`, `Time`, `Timer` and by `Randomize` without a seed. `Rnd` uses VB's 24-bit generator; the seed is per Runtime, and a fresh Runtime always starts with the same sequence.
25. **`BasicScript.reservedNames`** is the keywords (including the phase 4 words `Class`, `Interface`, `Inherits`, `Property` and so on), the built-in functions and constants, and `Debug`, `Open`, `Close`, `Print`. `Page` and `Control` are deliberately not in it.

Host objects:

26. **Functions are called whenever they are read**: a function-valued member, and a global that is a function, also without parentheses and also as the object of a member access (`Factory.Name` calls `Factory` first). A host that wants a callable object with members should use a plain object with the `hostCall` hook. A function held in a variable (got with `Set` from a hook) is not called until it is given arguments.
27. **`hostGet`**: what it returns is final; it is not called again and not indexed. `obj.Name(args) = v` reads the member (through `hostGet(name, undefined)` or normal lookup) and then stores through `hostLet` or into the JavaScript array; `hostSet` is only for `obj.Name = v`.
28. **Arrays cross the boundary as copies** in both directions. The one exception is `obj.Items(i) = v` (and `Global(i) = v`), which writes into the JavaScript array itself.
29. **Promises**: awaited for member values, call results, global values, hook results, and each item of a `For Each` over an iterable. Promises nested inside arrays are not awaited.
30. **An error from the host** is 440 with the host's message and `cause`. That includes a `RuntimeError` from a nested `runtime.call` that a host function lets through: the outer script sees 440, and the inner error is the cause.
31. **`TypeName` of a host object** is its constructor's name, or `Object` for plain objects and functions.
32. A global that has disappeared by the time it is used is error 424. A host global cannot be assigned to (compile error at link time).

## 5. Not done, and limits

- Nothing from section 6's "not supported yet" list, by design.
- **A single instruction cannot be interrupted.** Time slicing, `abort()` and `maxSteps` act between statements. Built-ins are linear in the size of their data (`Like` is text length times pattern length), so this only matters for very large strings or arrays.
- `Currency` is a double rounded to four decimals on assignment, not a scaled integer.
- `For Each` over an unallocated dynamic array is error 9 (VB: 92).
- The command-line runner has no interactive `InputBox`: it returns the default text, and `MsgBox` prints its prompt.

## 6. Conformance runner conventions

- Every `.bas` under `tests/conformance/` (any depth) is one test. Only module-level code runs; `Sub Main` is not called automatically.
- `.out` is compared exactly (each printed line plus `
`; no file means no output). `.err` is `runtime <n>` or `compile`, optionally followed by `line <n>`; for a compile error the line is that of the first error.
- Fixed clock: Monday 14 December 2026, 15:30:45 local time. No host globals, no dialog functions, `maxSteps` 20,000,000.
- Programs run in a worker thread; one that is still running after 20 seconds is stopped and fails alone.

## 7. For phase 4

- **`GoTo` and labels**: the generator already works with labels and jumps (`label`, `jump`, `mark` in `compiler.js`); the parser has the label rule and only needs to stop refusing it.
- **`On Error`**: the `catch` in `execute` is the one place where every runtime error arrives, already located. A handler table per `Procedure` plus handler state per `Frame` goes there; `Frame.base` is the operand stack height to unwind to. `Resume Next` needs the start of the next statement: `STMT` instructions mark statement starts.
- **Objects**: any JavaScript object that is not a `BArray` or `DateValue` is an object reference, so class instances can be ordinary objects of an engine class. Member access, assignment and `For Each` all go through `host.js` (`getMember`, `setMember`, `letMember`, `callValue`, `enumerate`), which is where dispatch on engine classes belongs; `Collection` can be built on the same hooks the host uses. `Me` is one more local slot.
- **Types**: `parseType` is the only place that turns a name after `As` into a type code.
- **Events**: `Runtime.call` already allows a handler to run while another procedure waits.
- **Debugger**: break and step belong on `STMT`; `lines` and `cols` give the position of every instruction, and a thread can be left suspended between any two instructions.

## 8. For phase 5

- There is no API yet for the host to read or write a module-level variable by name (HTML pages bound to script variables will need one); the storage is `unit.vars` with the names in `unit.symbols`, so it is a small addition to `Runtime`.
- `Dim d As Storage` needs type names that come from the host (see section 4, unsupported features).
- Under `Option Explicit` host globals must exist, or be answered by `resolveGlobal`, before the modules are linked.
- `runtime.has('Main')` followed by `runtime.call('Main')` is the intended way to start; the command-line runner does the same with `--call Main`.

# Phase 4: objects and error handling

Built against `docs/specs/basic-spec-objects.md`, with the rulings that were folded into it. Phase 4 was started by one builder and finished by another; the first left the parser, `classes.js` and most of the compiler, the second wrote `objects.js`, the virtual machine's part, the Runtime API and the tests, and changed what testing showed to be wrong.

## 9. What was added

| Path | Content |
|---|---|
| `engine/classes.js` | `ClassDef`, `InterfaceDef`, `EnumDef`, `HostType`, `NativeType`; the member table of each class (one Map for the whole chain, overrides in place); every link-time check of sections 1 to 4 |
| `engine/objects.js` | `Frame`; `bindParam` / `bindDynamic`; member access on instances (`memberGet`, `memberSet`, `memberLet`, `index`, `storeIndex`); construction; `Collection`, `Dictionary`, `Err`; `WithEvents`, `RaiseEvent`, `hostListen`; host base objects |
| `tests/classes.test.js`, `inheritance.test.js`, `events.test.js`, `collections.test.js`, `errors.test.js` | Sections 1 to 8, including every compile error the specification names, each with its line |
| `tests/objects-host.test.js` | Sections 9 and 10 with fake host objects |
| `tests/objects-vm.test.js` | The hard requirements with objects in play: no JavaScript recursion, suspension anywhere, stacks, the load order |
| `tests/conformance/objects/` | 79 conformance programs written with the engine |
| `tests/conformance/independent-objects/` | The programs written from the specification alone by the other helper (583 at the time of writing) |

**Measured.** 1781 tests in `npm run test:basic` (505 unit tests, 1275 conformance programs and the runner's own check), about 7 seconds, all passing. Benchmark: the loop of section 2 takes 125 to 150 ms inside the suite on the development machine. Phase 3 reported 124 ms; its virtual machine (the file is in the first commit of the repository) run side by side with the new one on the same instructions gives 127 to 145 ms against 120 to 150 ms, so the difference is within the noise of the machine. The mutation test was run by hand over more than a million mutants of the phase 4 programs, with the phase 4 keywords among the scraps. With the generator of `robustness.test.js` it found nothing; with a better one (the low bits of that generator repeat) it found one defect, an Enum member that depends on itself through a later member, which made `compile` throw something that was not a `CompileError`. That is fixed and tested, and `objects-vm.test.js` now has a mutation test of its own with the better generator. After the fix: no exception other than `CompileError` and positioned `RuntimeError`, no internal error, no hang.

**Changed and deleted expectations** (as agreed: only tests whose whole point was that a phase 4 feature is refused):

- `tests/parser.test.js`: the 27 rows of the "not supported yet" table for `Class`, `Inherits`, `Interface`, `Implements`, `Property`, `Event`, `RaiseEvent`, `WithEvents`, `New`, `On Error`, `Resume`, `GoTo`, `Enum`, `Me`, `TypeOf` and line labels became rows of two new tables: "phase 4 syntax" (each now parses) and "misplaced" (a declaration outside the place it belongs, with its message). Rows for things that are still refused were added (`Return`, `On x GoTo`, `On x GoSub`, `GoTo 100`, `On Error GoTo 100`, `Resume 10`). The test "reports an unsupported feature as a CompileError" uses `Type` instead of `Class`. `Dim x As Widget` is no longer a parse error (the type is resolved at link time).
- `tests/cli.test.js`, `tests/runtime.test.js`: one test each used `Class` as the unsupported feature; they use `Type` now.
- `tests/conformance/core/compile/`: `class_is_not_supported_yet`, `goto_is_not_supported_yet`, `on_error_is_not_supported_yet` were replaced by `type_is_not_supported_yet`, `gosub_is_not_supported_yet`, `on_goto_is_not_supported_yet`.
- `tests/conformance/independent/compile/`: deleted `unsupported_class_block`, `unsupported_enum_block`, `unsupported_interface_block`, `unsupported_new_in_dim`, `unsupported_new_in_set`, `unsupported_on_error_goto_0`, `unsupported_on_error_resume_next`, `unsupported_resume_statement`, `unsupported_withevents_declaration` (`.bas`, `.out`, `.err` each). The other `unsupported_*` programs there for phase 4 words still pass untouched, because what they contain is still a compile error on the same line for another reason (an `Event` outside a class, a `GoTo` to a label that does not exist, and so on).

## 10. How the engine does it

- **Members by name.** An `Instance` is `{ cls, f }`: its `ClassDef` and one array of field slots for the whole chain. `cls.members` maps a lower-case name to the member as the most derived class has it, which is all that virtual dispatch needs. Fields used by bare name inside the class are direct slot instructions (`LDFLD`, `STFLD`); everything else goes through `MEMGET`, `MEMSET`, `MEMLET`, whose operand carries the name, the class of the code that asks (for `Private` and `Protected`), the names of named arguments, and for `MyBase` the member to use without looking at overrides.
- **Early binding is a link-time check only.** `Generator.staticType` gives the declared class or interface of an expression (variable, parameter, field, function result, `Me`, `New`, `With` object, member chains of those); `checkMember` then insists that the member exists and is accessible. The instructions are the same as for late binding.
- **Calls are frames.** `objects.js` never runs BASIC code: a function that has to call a method, an accessor, a constructor or an event handler pushes a `Frame` on the thread and returns, and `execute` carries on with it. Where something must happen after such a call (index the result of `obj.Items(1)` when `Items` takes no parameters; the `As New` fields and `Class_Initialize` of a whole chain) the engine pushes further frames underneath: small procedures it makes up (`objects.stub`, marked `hidden`) or the initialisers in reverse order. Hidden procedures never show in `basicStack` or give an error its position.
- **Construction** is compiled into `Sub New` (every class has one; a made-up one is hidden): `CTORPRE` (first constructor of the object only: `As New` fields of the chain, base first), the `MyBase.New` arguments and call, and in the root class `CTORROOT` (host `create`, may suspend) and `CTORINIT` (`Class_Initialize` of the chain, base first). The bodies then run on the way back up. `ENDNEW` after the outermost constructor binds host events. `Class_Initialize` and `Sub New` are not members: they cannot be called, inherited or overridden.
- **On Error.** A procedure that contains an `On Error` statement gets two tables, `retry[pc]` and `next[pc]`: for every instruction, where its statement starts and where the following statement starts (for a block header: the first statement inside). A `Frame` has `handler` (none, Resume Next, or the label's address), `handling` and `errPc`. The one `catch` in `execute` looks for the innermost frame that has a handler and is not handling, cuts the frame stack and the operand stack back to it, fills in `Err`, and jumps. `Resume` uses the tables with `errPc`. Every statement boundary has an empty operand stack (loops, `With`, `Select` and `For Each` keep their state in local slots), which is what makes the cut safe.
- **Err** is one object for all scripts (`BasicScript.errObject`); what it shows is the `ErrState` of the thread that asks. The bare name `Err` compiles to its number, except where an object is wanted (`Set`, `With`, before a dot).
- **Events.** A `WithEvents` variable takes two storage slots: the object and what it is attached to. Storing into it (`STWE`) detaches and attaches. An instance keeps its listeners in `sinks`, in attach order; `RAISEEV` runs the handlers one by one as frames, the arguments staying on the operand stack so that `ByRef` results travel. Host objects are subscribed through `hostListen`; each callback starts a thread.
- **Type names** (classes, interfaces, enums) are kept apart from the other names of a module (`unit.types`, `Runtime._publicTypes`).

## 11. Points where the specification had to be interpreted

Language:

1. **A type name does not clash with a variable or procedure of the same name.** `Dim account As Account` is legal at module level (names ignore case, so this is what VB.NET code usually looks like). In expressions the variable wins; `Colour.Red` still means the Enum member when a variable is called `colour`. Two types of one name in a module are an error, as are two public ones across modules. An undeclared name that is a class name is not made into a variable (`Set b = New B` without `Dim b` is "b is a class").
2. **`Resume` when not handling** is error 20, and an ordinary error: skipped under `On Error Resume Next`, caught by a caller. The one exception: with `On Error GoTo` in force in the same procedure it is not sent to that handler but passes to the caller, as an error raised while handling does. Otherwise the classic mistake (no `Exit Sub` before the handler, and a plain `Resume` in it) would go round for ever; VB5 reports error 20 there too.
3. **Handling ends only with `Resume` or by leaving the procedure.** A `GoTo` out of the handler does not end it: a later error in that call passes to the caller.
4. **One `Err` per thread** means a helper called from a handler that raises and skips an error of its own (under its own `On Error Resume Next`) leaves that number in `Err` for the handler.
5. **`Err.Raise 1001`** by a script is an ordinary error. Only the error the engine raises for `maxSteps` cannot be caught (it is marked, not recognised by its number).
6. **Standard texts.** `basic.js` has the texts of the usual Visual Basic run-time errors (53 "File not found", 76, 91 ...), so `Err.Raise 53` gets its usual description; any other number gets "Application-defined or object-defined error".
7. **`obj.Name(args)` where `Name` takes no parameters** (a Function or a Property Get): the call is made, and the arguments index what it returned (an array element, or the Default member of an object). If the result cannot be indexed the error is 450. A field with arguments is indexed the same way. (For a procedure of a module phase 3's rule stays: error 450.)
8. **A Default member is used only with an argument list** (`obj(1)`, `obj(1) = x`). An object where a plain value is needed is still error 438, whatever its Default member.
9. **Overriding** keeps the parameter count and the kind; the access of the override is its own. `Protected` is judged by the class that first declared the member, so a base class can call an override of its own `Protected Overridable` member.
10. **`Static` variables in a method** belong to the procedure, not to the instance (VB5 gives each object its own).
11. **`Friend`** means `Public` for members and for `Class`, `Interface` and `Enum`. `Friend Sub` in a module is still refused (a phase 3 expectation).
12. **A variable declared `As` an Enum** is a Long; `Dim WithEvents x As SomeEnum` is therefore a link-time error.
13. **The function's own name with arguments on the left of `=`** (`Table("k") = 1` inside `Function Table`) is a compile error; use a local variable.
14. **Labels.** The phase 3 rule stays and bites more often now: `Greet : Greet` at the start of a line is the label `Greet` followed by one call.
15. **Loops entered without their header** (ruling): the limit of a `For` is NaN, and the state of a `For Each` is Empty, until the header has been evaluated completely; `Next` then ends the loop.
16. **Warnings** for a procedure that only looks like a handler are produced at link time when the type of the `WithEvents` variable is a class, an interface or a built-in class, and at run time (once) when it is `Object` or a host type.
17. **A trial compile** (`BasicScript.compile` on one module) cannot see other modules or the host, so a class whose base it cannot find is left unchecked where the base matters (`Overrides`, `MustOverride`, `Implements`, `MyBase`, `RaiseEvent`); linking checks it.

Host:

18. **`runtime.create` resolves to the instance itself**, also for a class on a host class; `runtime.call`, `invoke`, `get` and `getVariable` follow the general rule (such an instance crosses as its host base object). `hostObjectOf` and `scriptObjectOf` accept either.
19. **Handlers of host events** take the arguments the host passes, by the rules of `runtime.call`: too few or too many reject with 449 or 450. A host that ignores the promise the callback returns will see an unhandled rejection when a handler fails.
20. **Named arguments to a member of a host object** are error 446 at run time (the receiver is only known then).
21. **Error 429** ("Object cannot be created") is what a script or the host gets when a host class's `create` returns no object, returns an object that already belongs to another instance, or when `runtime.create` is asked for a `MustInherit` class or one whose `Sub New` is not `Public`. An exception from `create` is 440 as usual. An unknown class name in `runtime.create` is 438, as the specification says for unknown names.
22. **Binding `member_Event` procedures** reads each candidate member of the host base object without calling it (through `hostGet` if the object has the hook, else the property itself); a member that is a function, a promise or not there is skipped silently. `selfName_Event` procedures need the hook on the host base object: error 459 otherwise. When the host class lists `events`, a `selfName_X` procedure for an unlisted event is a link-time warning.
23. **Bare names in a class on a host class.** If the host class lists `members`, those names mean the host object (before module-level names, also under `Option Explicit`) and any other unknown name is an ordinary one. Without the list, an otherwise unknown name is a member of the host object, or a compile error under `Option Explicit`.
24. **`setVariable`** follows the variable's declared type; a fixed-size array cannot be assigned (error 13), a dynamic one takes the array's shape. For a `WithEvents` variable it attaches the handlers.
25. **`hasMember`** does not ask the `hostGet` hook of a host object (it would have to call it); it looks at properties only.
26. **Extra error numbers** in phase 4, beyond section 11 of the specification: 429 and 446 (above), and the texts of section 11, point 6.

## 12. Not done, and limits

- `For Each` over an instance of a user class (by specification); `Implements` per member; `Shared`, `Overloads` and the rest of the refused list.
- Argument counts of early-bound method calls are not checked at link time; they are errors 449 and 450 when the call runs, as for procedures.
- `Implements` compares names, kinds and parameter counts, not parameter types or `ByRef`.
- The objects of a `WithEvents` variable are released only when the variable is assigned again; an instance that goes out of use while its `WithEvents` fields still hold objects stays subscribed to them (there is no `Class_Terminate`).
- An error raised and handled costs a few microseconds (a `RuntimeError` is made without a JavaScript stack; the BASIC stack is only built for an error nobody handles).

## 13. For the designer task and the kernel

- **Where designer blocks attach.** `ClassDef.designInits` is already run by `CTORINIT`, base class first, after the host base object is linked and before `Class_Initialize`: a made-up procedure per Page or Control block that holds the property lines and child blocks is all that is needed at run time. `Generator.lookup` is where the names of child blocks become known.
- **Load order**: see section 1. `plugins/script.basic.js` and `tests/browser/basic.html` list the files too.
- **Host types and host classes may share a name** (a control type is both): `Inherits FormPage` finds the host class, `Dim p As FormPage` the host type.
- **`resolveType`** results are cached by name once they are a function; **`resolveHostClass`** is asked again at every link.
- **Events with arguments.** A handler must declare as many parameters as the host passes (point 19).
- **`rebind(instance)`** is synchronous and cheap; it may be called with the instance, its host object, or anything else (ignored).

# Page and Control blocks (the language part of phase 5)

Built against `docs/specs/basic-spec-designer.md`. `plugins/script.basic.js` (written by the lead against the same specification) was not changed; with it, the kernel and the demo scripts in `app/scripts/` the engine was tried by hand: `Page.Notes` and `Page.About` are built from their blocks, their handlers run, and the HTML page's model reads the public fields.

## 14. What was added

| Where | What |
|---|---|
| `parser.js` | `designerAt`, `parseDesigner`, `parseDesignerItem`, `parseChild`: a Page or Control block is a `Class` node with `designer` and `design` |
| `classes.js` | the default base class, `designerNames` (child names, their checks, and the made-up procedure `(designer)` of the class) |
| `compiler.js` | `Generator.designItems` (the content of a block as instructions), bare child names in `lookup`, the instruction `ADDCHILD` |
| `objects.js`, `vm.js` | `addChild`; Runtime: option `designers`, `designerClasses()`, `adopt()`, `fieldNames()`, `peek()` / `poke()`, `peekVariable()` / `pokeVariable()`, `host.activity()` |
| `tests/designer.test.js` | 22 tests with fake host classes, one for each rule of the specification's section 4 |

1804 tests in `npm run test:basic` after this part, all passing; the benchmark is unchanged. A mutation run over designer programs (240,000 mutants of the demo scripts and of the test programs, in a Runtime with fake host classes whose `create` and `addChild` sometimes return promises, each surviving block created, its controls' events raised, `rebind`, `peek` and `poke` called) found nothing. The lead's browser scenario that runs every conformance program in headless Chromium passes with the phase 4 programs included. The three rows of `tests/parser.test.js` that expected "Page blocks are not supported yet" / "Control blocks are not supported yet" were replaced: two are now rows of the table of sources that parse, and the third (`Page Orders Inherits BasePage` on one line) is an error case in `designer.test.js`. `conformance/independent/compile/unsupported_page_block` and `unsupported_control_block` still pass untouched: without a `designers` option a block without `Inherits` is a compile error on its first line.

## 15. How it works

- A designer block is a class in every respect; nothing at run time knows the difference except `ClassDef.designInits`, the chain's `(designer)` procedures, which `CTORINIT` runs base class first between linking the host base object and `Class_Initialize`. That is the specified order for `New`, `runtime.create` and `runtime.adopt` alike (`adopt` links the given object before the constructor starts, so `CTORROOT` finds the host base object there and asks the host class for nothing).
- A property line at the top of a block is compiled as the statement `Me.Name = value` (so it is early bound against the class, and reaches a field, a property or the host base object). A child block is `ADDCHILD` (calls the host class's `addChild(parentHostObject, typeName, name)`, waits if it returns a promise) and then its own lines, assigned late bound to the object the host returned, which is kept in a local slot of the procedure meanwhile. If the host returns an object that is the host base object of a script instance (a control backed by a Control block), the lines reach that instance's members first, as anywhere else.
- The name of a child block is known to the code of the class (and of classes derived from it) as a bare name; it compiles to a member of the host base object, looked up when it is used. The host is expected to make the child reachable under that name on the object `create` returned (the kernel's controls do).
- `peek`, `poke`, `fieldNames`, `peekVariable` and `pokeVariable` touch storage directly; `poke` applies the field's declared type (an object as by `Set`, anything else as by `Let`; a `WithEvents` field attaches its handlers) and throws `RuntimeError` 13, 6 or 438. They accept the instance or its host base object.

## 16. Points where the specification had to be interpreted

1. **An error in designer content** is the error of the creating statement in the sense that matters to scripts (that statement fails, and `On Error` there sees it); its position (`line`, `Err.Line`) is the property line or child block that failed, and `basicStack` shows `Name.(designer)` above the creating statement. A host that makes no child gives 429; an exception from `addChild` is 440.
2. **`Page X Inherits Y` on one line** is a compile error that says where `Inherits` goes; the block is still read.
3. **A property line is `Name = value` only**: `Font.Bold = True` and `Cell(1) = 2` are compile errors ("A property line assigns to one name"). Any word may be the name, reserved ones included (`Type = "x"`), since no declaration starts with a word and `=`.
4. **A child block is two names alone on a line, neither a reserved word.** Anything else that is not a declaration is an error, so a call written in a block body (`RefreshList lstNotes`) is read as an unclosed child block, as the specification says. `End Xyz` inside a child block that closes nothing open is reported as a misspelt closer ("Expected End Button but found End Buton") and taken as the closer.
5. **Child names** must be unique among the child blocks of their own block (nested ones included) and differ from the members that block declares; a name that a base class uses is not checked (the host decides what a second child of that name means).
6. **Property lines and child blocks in a plain `Class`** are compile errors that name them; a Page or Control block inside a procedure or another block is one error, and the block is skipped.
7. **A block without a host base** (it inherits from a script class that has none) may have property lines, which then must name members of the class; child blocks are a compile error there, as for a host class without `addChild`.
8. **`designerClasses()`** lists Private blocks too (the kernel has to build them); `base` is the name as written after `Inherits`, or as given in the `designers` option.
9. **`adopt`** needs a class built on a host class (429 otherwise) and a host object that belongs to no other instance (429); the arguments go to `Sub New`, and those of `MyBase.New` are evaluated but have nobody to go to.
10. **`host.activity()`** is called when a thread finishes (also when it ends by `End` or `abort`), fails, or starts waiting for a promise; not at the end of a time slice. What it throws is ignored.

    **`host.ended(info)`** is called once for each `End` that runs, with `{ runtime, run, script, line }`, before the call that ran it settles (the Runtime among them, so that a host of several can tell a run made to try unsaved text from its live one). The call still resolves as if it had returned. What `ended` throws is ignored.
11. **`runtime.link()`** is synchronous: it returns nothing or throws the `CompileError` (awaiting it works).

## 17. For the kernel

- The engine calls `addChild` on the host class at the root of the instance's chain, also for children of children.
- A member of the host base object that is linked to a script instance (a control backed by a Control block) is matched against the events of that instance's class chain first: `member_Event` is then attached as a `WithEvents` variable would attach it (a listener of the page in the instance's `sinks`; the handler runs inside the `RaiseEvent`). Only for an event the class does not declare is the host object behind the instance asked through `hostListen`. `rebind` removes and renews both kinds.
- Children that arrive later (an HTML fragment) are not bound until `rebind`; `rebind` keeps the `selfName_Event` subscriptions and renews only the `member_Event` ones.
- Under `Option Explicit` a bare host member name in a block needs the host class's `members` list; child names never do.
- A host object belongs to one script instance for good (the link is a property under `BasicScript.scriptSelf`); `create` returning, or `adopt` being given, an object that already has one is error 429. A second Runtime would see the links of the first.

