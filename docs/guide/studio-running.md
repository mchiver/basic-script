# The Studio: running

F5 runs the program that is open. This page says what is run, where its output goes, and how a program is stopped.

![The Studio with the sample language/bank, after F5: what the program printed is under Output](../images/studio.png)

## Running

| To do this | Press |
| --- | --- |
| Run the program: every file of the folder, and then `Main` if there is one | F5 |
| Run the file in front alone | Ctrl+F5 |
| Call one public procedure that takes no arguments | Run, Run Procedure… |
| Stop the program | Shift+F5 |
| Check the program without running it | F7 |

The files are run as they are on screen, saved or not.

## Output and errors

What `Debug.Print` writes appears under **Output**, at the bottom. A run ends with a line that says how long it took.

A mistake the compiler finds is listed there with its file and line, and nothing is run. An error while the program runs is shown with its number, its message and the procedures that were being run. Each of these is a link to its line.

By default the Studio also holds the program at a run-time error, so that its variables can be looked at: see [Debugging](studio-debugging.md).

## A program that never ends

A program runs apart from the Studio's window, so the Studio stays usable whatever the program does. Shift+F5 ends it at once, also in the middle of an endless loop.

The Settings have two limits, both off at first: a number of statements, and a time. A program that goes past one is stopped with an error.

## Programs with forms

Each form the program shows gets a window of its own. Closing the window closes the form. A form shown with `Show vbModal` holds the others until it is closed.

The run ends when `Main` has returned and the last form is closed, or with Shift+F5.

## What a program can reach

Run from the Studio, a script has the language and the forms, and nothing else: no files, no network. A program written for an application uses the objects that application hands it, and is run in that application. The Studio then connects to it: [Opening the Studio on your scripts](studio-on-your-scripts.md).

## The Runner

The Runner is the Studio without the editor: a window that runs a folder's program and shows what it prints. In the folder `editor` of the repository:

```
npm run runner -- --folder ../samples/forms/hello-form
```

F5 runs the program again, and Shift+F5 stops it.

## Where to go from here

- [Debugging](studio-debugging.md): holding a program at a line.
- [The command line](command-line.md) runs programs without a window.
