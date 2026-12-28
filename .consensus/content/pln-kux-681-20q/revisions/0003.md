# Forms 4: Forms run in the Studio and the Runner

Step 4 of "Forms in the Studio". When it is done, F5 in the desktop Studio runs a program with forms: each form opens in a window of its own, its buttons work, and its event procedures can be held at a breakpoint. The Runner shows forms the same way. Forms in a web page are step 5.

## What you will see

- **F5 on a program with forms** calls `Main`, and each form `Main` shows opens in a window. Typing and clicking on it run its event procedures; what they print goes to Output as today.
- **Each form has its own window**, with the form's title as the window's title. `Show` opens it or brings it to the front, `Close` closes it, and closing the window with its own button closes the form (it raises `Unload`).
- **A form shown modal**: `frmAsk.Show vbModal` opens the form in front of the others, which cannot be used meanwhile, and the script goes on only when it is closed.
- **The run ends** when `Main` has returned and the last form is closed. Stop (Shift+F5) ends it at once and closes every form.
- **The debugger works as today**: a breakpoint in an event procedure holds the program when the button is pressed; step, look at variables, continue. While the program is held, its forms do not take clicks.
- **An error** in an event procedure is shown under Output with its line, and the form goes on, unless "pause on error" holds it there.
- **The Runner** opens the forms of the folder it runs in the same way.
- **In the Studio in a web page**, a program with forms is not run yet; F5 says so in plain words. That is step 5.

## What starts

- **F5, Run Program**: the whole program, and `Main` is called. Nothing else starts; `Main` shows the forms it wants. A program with forms and no `Main` shows nothing, and F5 says so.
- **Ctrl+F5, Run Current File Only**: if the file on screen has a `Page` block, that form is shown (the one the cursor is in, where the file has several). The whole program is loaded for it, so that the form may use a `Control` block or a procedure of another file, and no `Main` is called. A file without a `Page` block runs alone and its `Main` is called, as today.

## How it is built

- **Where the program runs.** A program with forms cannot run in a worker, which has no page to draw in. It runs in a hidden window of its own, with the engine, the forms runtime and the same messages the worker has today (run, print, done, failed, breakpoints, paused, ask). A program without forms runs in the worker as before.
- **Where a form is drawn.** The forms runtime is given a place for each form, as in step 2: here, the page of a new window that belongs to the hidden one. This is tried first, before anything is built on it: that Electron lets a sandboxed page open such windows and draw into them. If it does not, the build stops and you are asked.
- **Stop** closes the hidden window, and its form windows go with it. A program that never returns costs nothing, as with the worker.
- **The forms runtime** gains what a window needs: a form can be shown modal, and whoever gives the place is told when a form opens and closes. It still knows only the place it is given.
- **The language** gains the constants `vbModal` and `vbModeless`, with its conformance programs and its place in `docs/language.md`.

## Not in this step

- Forms in a web page, and forms of a host (step 5).
- Where form windows open on the screen, their size remembered, their icons.
- Menus, dialogs such as `MsgBox` and `InputBox`.

## Decided by the agent

- Whether a program has forms is seen from its text before it runs: a `Page` or `Control` block anywhere in it.
- The run ends when `Main` has returned and no form is open, as Visual Basic has it.
- A form window is as large as its form needs at first, within the screen, and can be resized.
- A form window has no menu of its own.
- The Studio's theme decides light or dark for the form windows, and for the form in the designer too.
- `Show` in a form's own `Sub New` raising `Load` too early (known since step 1) was not mended in this step: it lies in the engine. A form is shown from outside its `New`.
- No new dependency. The version does not change in this step and nothing is published.

## How it is checked

- First, the trial of windows under the Studio's safety settings.
- `editor` `npm test`, in a real window: F5 opens a form's window; a click on its button runs the event procedure and prints; a second form; a modal form holding the script; closing the window raises `Unload` and ends the run; Stop closes all; a breakpoint in an event procedure holds and continues; an error in one is shown with its line; a program without forms still runs in the worker; the Runner.
- Root `npm test`: `vbModal`, and the forms runtime's modal `Show` and open and close notices, under Node.
- `npm run test:browser` stays as it is.
- By hand: a small program with two forms, run and debugged, in light and dark.
- The whole suites once at the end.
