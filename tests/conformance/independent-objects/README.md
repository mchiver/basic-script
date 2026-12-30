# Independent conformance programs for phase 4 (objects and error handling)

These 583 programs check the BASIC engine against its specification rather than against itself. They were written from `docs/specs/basic-spec-objects.md` (with `docs/specs/basic-spec.md` for the core language) and from knowledge of Visual Basic 5 and VB.NET, without looking at the engine in `lang/basic/`, at its unit tests, at its notes or at its own conformance programs. The suite for the core language, written the same way, is in `../independent/`.

Run them with `npm run test:basic`; the runner (`tests/basic/conformance.test.js`) reports each program as its own test.

## Format

As in section 11 of the core specification. Each program tests one idea:

- `<name>.bas` is the program. Only its module-level code runs.
- `<name>.out` is the exact text it must print, each line followed by a line feed (empty when nothing is printed).
- `<name>.err`, when present, is the failure the program must end with: `runtime <number>` or `compile`, optionally followed by `line <n>`. The `.out` file then holds what was printed before the failure. The line is given only where the specification leaves no doubt about which statement is at fault; for a compile error it is the line of the first error the engine reports.

Programs use no host objects, no clock and no random numbers. A program that must fail to compile prints a line first (`"never printed"`), so an engine that only finds the problem at run time fails the test.

## What is covered

| Folder | Programs | Covers |
|---|---|---|
| `classes/` | 160 | Section 1: fields and their defaults, visibility (`Public` / `Private` / `Protected` / `Dim` / `Friend`), methods, `Property Get` / `Let` / `Set`, parameterised and default properties, constructors, `Class_Initialize`, `As New` variables and fields, `Me`, typed object variables, `TypeName` / `TypeOf` / `Is`, early binding (compile errors) against late binding (error 438), privacy per class |
| `unsupported/` | 17 | Section 1, last item: the VB.NET features that must each be a clear compile error |
| `inheritance/` | 87 | Section 2: `Inherits`, the overriding rules and each of their compile errors, virtual dispatch, `MyBase`, `MustInherit` / `MustOverride`, constructor chaining, the construction order, `Protected`, one name per object along the class chain |
| `interfaces/` | 40 | Section 3: `Interface`, `Implements` and its link-time checks, interface inheritance, variables of an interface type, `TypeOf` |
| `events/` | 41 | Section 4: `Event` / `RaiseEvent`, `WithEvents` at module level and as a class field, attaching and detaching, listener order, `ByRef` results, errors in handlers |
| `collection/` | 36 | Section 5: every member and error of the `Collection` table |
| `dictionary/` | 30 | Section 5: every member and error of the `Dictionary` table |
| `enums/` | 15 | Section 6 |
| `labels/` | 25 | Section 7: labels, `GoTo`, and the jump forms that stay unsupported |
| `errors/` | 120 | Section 8: `On Error`, the three `Resume` forms, the "next statement" rule (nested blocks, failed block headers, single-line `If`), handling state, the `Err` object and when it is cleared, `Err.Raise` / `Error`, propagation through calls, constructors, property accessors and event handlers, uncaught and uncatchable errors |
| `programs/` | 12 | Longer programs that mix the features |

Where the specification is silent, the expectation is Visual Basic 5 behaviour for error handling, events and `Collection`, and VB.NET behaviour for classes, inheritance and interfaces. Where Visual Basic differs from the specification, the specification wins.

## Conventions the expectations rely on

- **Early and late binding.** A member used through a receiver with a declared class or interface type that the type does not have, or that is not accessible there, is expected to be a compile error; the same access through `As Object` or a Variant is expected to be error 438 at run time. Many ideas therefore come as a pair of programs, `..._compile_error` and `..._runtime_438`.
- **Error text.** The exact text of `Err.Description` is asserted only after `Err.Raise` (or the `Error` statement). For errors the engine raises, programs check only that the description begins with the standard text.
- **`Err.Source`.** The runner names each script after its file, so `errors/err_source_defaults_to_script_name` expects the file name.
- **The step limit.** `errors/step_limit_is_not_catchable` runs until the runner's step limit stops it, so it is the slowest program of the suite.
- **Names.** Identifiers carry a digit where a plain word could clash with a keyword or built-in (`Show1`, `Run1`, `Parent1`).

## Points the specification leaves open

These were noticed while writing the suite. No program asserts them, so the engine is free here until the specification says more:

- whether a class implements an interface just by having the members, without naming it in `Implements` (the suite assumes `Implements` is required: `interfaces/interface_variable_wrong_object_13`);
- `Private` members of another instance of the same class reached through `As Object` or a Variant, and `Protected` members reached through a receiver declared as the base class from code in a derived class;
- a failed `Case` expression under `On Error Resume Next`, and which error number `For Each` over `Nothing` raises;
- listeners attached or detached by a handler while the event is being raised, and setting a `WithEvents` variable to the object it already holds;
- whether the declared types of an event's parameters convert the arguments when the handler leaves its parameters untyped;
- error 459 for script objects (a `WithEvents ... As Object` variable with handlers given an object that has no events at all);
- the order of modifiers (`Overridable Public`), `Private Sub New`, and assigning to `Err.Number` or `Err.Description`;
- the order in which the `As New` fields of a base class and of a derived class are created relative to each other (within one class it is declaration order).

## What is not covered

Host objects and the JavaScript API (section 9 and 10 of the specification) and anything that needs more than one module (a public class name defined twice, `Private` classes seen from another module) cannot be expressed in this format; the engine's unit tests cover them.
