# Forms 5: A host gives forms a place

Step 5 of "Forms in the Studio", and its last. When it is done, forms run wherever BasicScript runs: in the Studio in a web page, and in an application that has forms of its own, with the Studio debugging them.

## What you will see

**The Studio in a web page, with no application.**

- F5 on a program with forms runs it. Ctrl+F5 on a file with a `Page` block shows that form, as in the desktop Studio.
- Each form appears in a small window inside the page, in front of the Studio: a title bar with the form's title, a close button, and it can be dragged aside. A modal form dims the others.
- `Show`, `Close`, `Show vbModal`, the end of the run, Stop, breakpoints in event procedures, errors under Output: all as in the desktop Studio.
- The message "Forms do not run here yet" is gone.

**An application with forms of its own.**

- The application makes its `Runtime` through the forms runtime and gives each form a place in its own page. Its forms are drawn there, not in the Studio.
- The Studio connected to it (in the same page, or over the pipe) designs its forms, shows the runs its event procedures start, and holds them at breakpoints. While a run is held, the application's forms take no clicks.
- The application says that it has forms. Connected to an application that does not say so, the Studio marks a `Page` or `Control` block as a mistake, with the words the application itself would give when it loads the file, and shows no designer for it.
- The sample application of `npm run web` gains a small form, shown in its page, so that this can be tried.

## How it is built

- **Where the program runs in a web page.** In a frame of its own in the page that is never seen, with the engine, the forms runtime and the messages the hidden window of step 4 has. Stop takes the frame away. The frame shares the page's thread: the engine gives way to the page as it runs, so Stop and Pause still work on a program that never returns. Both are tried first, before anything is built on them.
- **Where a form is drawn in a web page.** The Studio gives the forms runtime a place of its own making for each form, in front of the workbench.
- **A host says it has forms** by making its `Runtime` through the forms runtime, and by nothing more: such a `Runtime` says so itself (`runtime.forms`), and the link reads that. The link tells the Studio (one word more in the protocol's welcome), and holds the forms while a run is held. `editor/PROTOCOL.md` says so.
- **The forms runtime** gains one call that makes all its forms take no clicks, and lets them again. The Studio's own run uses it too.
- **`docs/forms.md`** gains what a host with forms does, and loses its sentence that windows and modal forms are not there yet.

## Not in this step

- The other ways a form could appear in a web page, offered as an option: in a panel of the Studio beside the code, or in a browser window of its own. A later step.
- A page that holds the Studio alone and wants to say itself where the forms go.
- Forms of an application in another process drawn inside the Studio's window; control types of a host's own. Both are outside the whole plan.
- Menus, `MsgBox`, `InputBox`.
- The open matters of step 4: `Show` in a form's own `Sub New`, and the editor's tests failing by timing in whole runs.

## Decided by the agent

- The Studio connected to an application never draws that application's running forms. F5 there runs in the application, as today.
- An application that says nothing of forms has none. That is what it would do with the file, so the Studio says the same.
- The forms the Studio shows in a page follow the Studio's theme.
- No new dependency. The version does not change in this step and nothing is published.

## How it is checked

- First, the two trials: a frame that draws into the Studio's page, and Stop on a program that never returns.
- `editor` `npm test`, in a real browser page: F5 shows a form in front of the Studio; its button runs and prints; a modal form; closing it ends the run; Stop; a breakpoint in an event procedure; Ctrl+F5. With the sample application: its form is shown in its page, a breakpoint in its event procedure holds and the form takes no clicks, and an application without forms has its `Page` block marked.
- Root `npm test`: the link's word about forms, and the forms runtime's new call, under Node.
- `npm run test:browser` stays as it is.
- By hand: `npm run web`, a program with two forms, in light and dark.
- The whole suites once at the end.
