# Forms 3: Forms are designed

Step 3 of "Forms in the Studio". It gives the Studio a design view. When it is done, a person opens a file with a `Page` or `Control` block, sees the form drawn beside its code, and lays it out with the mouse and the keys: controls added, moved, removed and renamed, properties set. Every change is a change of the text. The form does not run yet; that is step 4.

## What you will see

Open a file that has a `Page` or `Control` block, in the desktop Studio or in the Studio in a web page. The code is there as always, on the left, and the form is on the right, with a bar between them to drag and a button that folds the designer away. The toolbox, the properties and the outline are views in the Studio's side area, with its other views. The four parts:

- **The form**, drawn with the controls of step 2, without its code running. Nothing on it can be used; it is there to be laid out.
- **The toolbox**: the control types that can be put on this form, in their groups. A `Control` block of the program is in it too.
- **The properties** of what is selected, in their groups, each with the editor that fits it: a tick, a list of choices, a box to type in. A property that is not written shows its usual value; clearing one takes its line away.
- **The outline**: the controls as a tree, as they hold each other.

A file with several blocks designs the one the cursor is in, and has a list to choose another. A file with none has no designer, and looks as it does today. "New Form…" and "New Control…", in the File menu, ask for a name and write an empty block.

## What you can do

- **Add** a control: drag its type from the toolbox onto the form, or double-click it to put it into what is selected. It gets a name of its kind (`btn1`, `txt2`) and its usual properties.
- **Select** by a click on the form or in the outline; several with Ctrl or Shift. The selected control is marked on the form, and its lines are shown in the code.
- **Move** a control by dragging it: to another place in the order, into another holder, into a cell of a Layout, or to an exact place in a Layout. A mark shows where it will go before it is let go. What cannot go there is refused, with the reason said.
- **Size** a control that has an exact place in a Layout, by its edges.
- **Remove** with Delete. **Copy, cut and paste**, with new names where the old ones are taken.
- **Rename** a control: its block, and every use of the name in the file, its event procedures included.
- **Go to its code**: a double click on a control goes to the procedure of its usual event (`btnSave_Click`), and writes an empty one if there is none. The properties list its other events, and each goes the same way.
- **Undo and redo** are the editor's: one thing done in the designer is one step, and Ctrl+Z works in either view.

## The text is the form

The designer keeps nothing of its own. It reads the block, and what it does is written into the text as whole lines. Typing in the code is seen on the form a moment later; a change on the form is seen in the code at once. Nothing is saved until the file is saved.

- Only property lines and child blocks are changed. Procedures, fields and comments stay as written.
- A property whose value is worked out when the program runs (`Caption = Title & "!"`) is shown as written and is not drawn; the designer leaves the line alone unless the person replaces it.
- While the block cannot be read (a half-typed line), the form stays as it last was, and the designer says what is wrong and on which line.
- A form built on another (`Inherits`) shows what it gets from that one, and only its own controls can be changed.

## How it is built

- **What reads and changes the text** comes from WebStarter's `lang/basic/design.js`, brought over into `editor/lang/design.js`. It needs only the language service, which is the same here. It is made to know a control type only by what is declared of it.
- **What draws the form** is step 2's drawing for a designer (`BasicScript.forms.draw(form, place, { design: true })`). The Studio makes the controls from the text with a forms runtime of its own and no program behind them.
- **The designer's four parts** are written new, in the Studio's own plain way (`editor/src/`), not with controls of the palette and with no library. WebStarter's are AngularJS and cannot come over.
- A host's control types are not drawn in this step: the parent plan leaves them out. A type the Studio cannot draw is shown as a named box, and can still be selected, moved and given properties.

## Not in this step

- Running a form (step 4), and forms of a host (step 5).
- Aligning several controls to each other, guides and a grid to snap to.
- A menu editor, the tab order as a tool, anything for controls the palette does not have.

## Decided by the agent

- The designer is part of the Studio's front end, so it is in the desktop Studio and in the web library alike.
- Names of new controls begin as WebStarter's do (`btn`, `txt`, `chk`, `cmb`, ...), numbered from the first that is free.
- The form is drawn again from the text after a short pause in typing, not at every key.
- Keys on the form: the arrows move the selection, Delete removes, Ctrl+C, X, V, Z, Y, F2 renames, Escape lets go of a drag.
- What the language service says of a control (its group, its usual event and property, a property's choices) is what the toolbox and the properties show. Nothing is written into the Studio by type name.
- The Studio's own tests drive the designer in a real window, as they do the rest of it. WebStarter's `design.scenarios.js` and the tests of `design.js` are brought over as far as they apply.
- No new dependency.

## How it is checked

- `editor` `npm test`: the text changed rightly for each action (add, set, move, remove, rename, copy and paste), and nothing else changed; in a real window, a control dragged from the toolbox, moved, sized, selected, removed and undone; a property set; code typed and the form following; a double click writing an event procedure; a block that cannot be read.
- Root `npm test` and `npm run test:browser` stay as they are.
- By hand: a form laid out from nothing in the desktop Studio, in light and in dark.
- The whole suites once at the end, root and `editor`.
