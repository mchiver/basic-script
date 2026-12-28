# Forms in the Studio

## What this is for

The owner's words, 2026-12-26: build out the editor (the Studio) to support forms.

As the agent understands them: a person who writes BasicScript can make a form, a window of controls such as text boxes and buttons, in the Studio, and see it work, as Visual Basic 5 let them. Today the Studio edits and debugs code only.

This draft is a frame. Nothing of forms was designed before it, so it settles what forms are and in what order they are built, and leaves the detail of each step to be worked out when its turn comes.

## What is there today

- **The language has forms already.** A form is a `Page` block, and a control made of other controls is a `Control` block. Each is a class with two additions: property lines (`Caption = "Save"`) and child blocks (`Button btnSave ... End Button`). There are no `.frm` files.
- **The engine draws nothing.** It creates the class, and asks the host for each control by its type name. What a Button is, and how it looks, is the host's.
- **The Studio cannot work with a form.** It colours and folds `Page` blocks, and its completion has rules for screens that came from WebStarter. But a host has no way to tell the Studio what its controls are: the definitions it sends carry plain classes and interfaces only. So a `Page` block in the Studio is underlined as a mistake, with a host or without one.
- **The Studio's own run has no place for a form.** F5 with no host runs the program apart from the window, where nothing can be drawn.
- **The Runner has an empty place** waiting for forms.
- **WebStarter has a form designer**, read on 2026-12-27 in `../webstarter.git`. It has four parts: the form drawn, a toolbox of control types, a list of properties, and an outline of the controls as a tree. How it works:
  - The text is the only truth. One file of the language service (`lang/basic/design.js`) reads a form from the text and works out which lines change when a control is added, moved, removed, renamed, pasted or given a property. It needs nothing of WebStarter, and the language service here is the same as WebStarter's, so it can be brought over as it is.
  - The host draws the form, with its own controls, in a page of its own, without running the form's code. It tells the designer where each control is. The designer lies over that page as a clear pane and takes the mouse and the keys.
  - The host declares its control types with what a designer needs: what a type may hold and where it may be put, its group and icon in the toolbox, its usual event and property, and for each property its choices, its group and its usual value. The language service here still takes all of that; the Studio's check of a host's definitions drops it.
  - The designer itself (the four parts) is written as WebStarter controls, and WebStarter's controls are drawn with AngularJS and Bootstrap. Neither can be brought over as it is.

## What forms cover

Two things a person could mean by forms in the Studio: laying a form out (a design view, with a list of controls to pick from and a list of properties to set), and seeing it run (F5 shows the form, and its buttons work). This plan covers both: the design view first, then running.

## The steps

Each step leaves the Studio working, and is built and accepted on its own.

1. **The controls.** BasicScript's own, brought over from WebStarter, and known to the Studio: what each is called, its properties and events, what it may hold, and which type a `Page` and a `Control` block stand on. After this step a form written as text is no longer a mistake, and completion knows the controls. No new view.
2. **The controls are drawn.** Each control of the palette, with plain HTML, in a place it is given.
3. **Forms are designed.** A design view of a `Page` or `Control` block: add, move and remove controls, set their properties, and go from a control to its event procedure.
4. **Forms run in the Studio and the Runner.** F5 shows the form. The Runner shows it too.
5. **A host gives forms a place.** In a web page, forms are drawn in a place in the page.

## The controls

The Studio is usable alone, as an IDE with no application behind it. So BasicScript has controls of its own: WebStarter's, brought over. Their model comes nearly as it is; their types keep their names, properties and events (Panel, Row, Column, Composite, Layout, Label, TextBox, NumberBox, DateBox, Button, CheckBox, ComboBox, ListBox, Alert). These fourteen come first. WebStarter's larger controls (the grid, tabs and panes, the tree, the HTML fragment, the code editor) come later, one at a time.

BasicScript runs any BasicScript, forms included. For that it has a **forms runtime** beside the engine: these controls as its default palette, and what puts a form on screen. It ships in the package `@mchiver/basic-script` itself, in a folder of its own. The engine's own files are unchanged: they have no controls and still run where there is no screen. The controls are drawn with plain HTML and a stylesheet of their own, with no library.

The forms runtime asks one thing of whoever runs the program: a place for each form. A host gives a place in its page. The desktop Studio and the Runner open a window for each form. A program with forms that is run with no forms runtime is refused, with a message that says why.

## Where forms are drawn

BasicScript owns the forms it shows: it draws them, with its own controls, wherever they are.

- **In the design view**, the form is drawn in the Studio, without its code running.
- **Run from the desktop Studio alone, or in the Runner**, each form opens in a window of its own. A form can be shown modal: the script waits until it is closed.
- **In a web page**, forms are drawn in a place in the page: the place a host gives, or one the Studio makes in front of itself. A browser does not let a program open windows freely. This is the last step, and its reach is decided when its turn comes.

A host does not bring control types of its own in this plan.

## How controls are placed

As in WebStarter, the holder decides. In a Panel, a Row or a Column the controls follow each other in order and carry no positions. In a Layout they fill cells of columns and rows, or sit at an exact place with X, Y, Width and Height.

## The text is the form

A form is stored as its `Page` block in a `.bas` file and nowhere else. The design view reads the block and writes it back; the code view shows the same text. A change in either is seen in the other, and nothing is saved until the person saves the file.

The form designer is part of the editor. The code is always shown. Where a file has a `Page` or `Control` block, the designer for that file is shown as well.

## Decided by the agent

- The steps are built in the order given: each needs the one before it.
- The design view changes only the property lines and child blocks of a block. Procedures, fields and comments in it are left as written.
- Every step keeps to the rule above the others: the Studio knows a control by what is declared of it, and by nothing else. The screen rules on fixed names that came from WebStarter are replaced in step 1 by what the controls declare, not added to.
- Run from the desktop Studio alone, a program with forms runs in a hidden window of its own, the form windows belong to that window, and Stop closes it, forms and all. That Electron allows this under the Studio's safety settings is tried first in step 4, before anything is built on it.
- The forms runtime knows only the place it is given, never whether a host or the Studio gave it.
- Each step is drafted in detail as a Subplan of this plan when its turn comes, with its own questions.

## Not in this plan

- Control types a host brings of its own.
- Forms of a host in another process shown inside the Studio's window.
- WebStarter's larger controls: the grid, tabs and panes, the tree, the HTML fragment, the code editor.
- Menus, dialogs, and controls bound to data.
- Packaging the Studio, and the other open matters listed in the Readme.
