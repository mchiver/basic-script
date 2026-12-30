# The Studio: debugging

To debug is to hold a running program at a line and look at it: where it is, how it got there, and what its variables hold. This page shows how that is done in the Studio.

![The Studio holding the sample language/bank inside a method: the procedures being run at the left of the Debug panel, the variables at the right](../images/studio-debug.png)

## Holding a program

A **breakpoint** is a mark on a line: the program is held when it comes there, before the line is run. Click beside the line number, or press F9 on the line. The same again takes it away.

Run with F5. When the program is held, the line is marked, and the **Debug** panel at the bottom comes forward.

A program is also held:

- **By F6**, wherever it is at that moment.
- **By the statement `Stop`** in the code.
- **At a run-time error that nothing handles**, on the line that failed. F5 then runs the program again from the start. This can be switched off in the Settings ("Pause on run-time errors").

## Going on

| To do this | Press |
| --- | --- |
| Run on, to the next breakpoint or the end | F5 |
| Run this line, and hold at the next | F10 |
| The same, but go into a procedure the line calls | F11 |
| Run to the end of this procedure, and hold where it was called | Shift+F11 |
| End the program | Shift+F5 |

## What is shown

- **The call stack**, at the left of the Debug panel: the procedure the program is in, and below it the one that called it, and so on down to where the run began. A click on one shows its line and its variables.
- **The variables**, at the right: those of the procedure (Locals), the fields of the object the procedure belongs to (`Me`), and those of the file (Module). An object or an array opens to show what is in it.
- **A name under the mouse**: rest the mouse on a variable in the code, and its value is shown.

## Breakpoints and editing

A breakpoint stays with its line while you edit. One set or cleared in a file that was changed after the program started takes effect at the next run.

A breakpoint on a line that runs nothing, such as a `Dim` or a comment, holds at the next line that does.

Run, Remove All Breakpoints clears them all.

## Scripts that run in an application

The same debugger works on scripts that run inside an application, with the application's own objects: breakpoints, steps and variables are the same. The application starts the Studio, or the Studio is part of its page. See [Opening the Studio on your scripts](studio-on-your-scripts.md) and [The Studio in your page](studio-in-your-page.md).

## Where to go from here

- [Errors](errors.md): what a script itself can do about an error.
- [A debugger of your own](debugger.md): the engine's debugger, for those who build an application.
