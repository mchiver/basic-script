# The command line

The package comes with a runner for the command line. It runs a program of one or several files with nothing but the language: no forms, and no objects of a host.

```
npx basic-script [--call Name] [--max-steps N] file.bas [more.bas ...]
```

In a project that took the package from npm the command is `basic-script`, and `npx` finds it. In a checkout of the repository it is `node bin/basic.js`.

## What it does

1. It compiles the files as one program. A file sees what the others declare.
2. It runs the code outside procedures, in the order the files were given.
3. It calls the public procedure named by `--call`, without arguments, if the option is there.

What `Debug.Print` writes goes to standard output.

```vb file=Tools.bas
Option Explicit

Function Shout(ByVal text As String) As String
    Shout = UCase(text) & "!"
End Function
```

```vb run with=Tools.bas
Option Explicit

Debug.Print "Loading."

Sub Main()
    Debug.Print Shout("two files")
End Sub
```

```text
Loading.
TWO FILES!
```

Saved as `Tools.bas` and `Main.bas`, the two are run with:

```
npx basic-script --call Main Tools.bas Main.bas
```

## The options

| Option | What it does |
| --- | --- |
| `--call Name` | After the code outside procedures, calls this public procedure. Without the option only the code outside procedures runs. |
| `--max-steps N` | Ends the program with error 1001 after so many statements. Without it a program that never ends runs until it is stopped from the keyboard. |

## When the program is wrong

Errors go to standard error, one a line, as `file:line:column: message`, and the exit code is 1. A run-time error is followed by the procedures that were running.

```vb run
Option Explicit

Sub Main()
    Dim n As Long
    n = 10 \ 0
End Sub
```

```text
Main.bas:5:5: runtime error 11: Division by zero
    at Main (Main.bas:5)
```

A program that ran to its end leaves the exit code 0.

## What it is for

- Trying the language, and the examples of the reference.
- Running scripts that only compute and print, from a build or a test.
- Checking that a program compiles: without `--call`, only the code outside procedures runs.

A program with forms needs the Studio, or the Runner that comes with it. A program that uses objects of a host needs that host.
