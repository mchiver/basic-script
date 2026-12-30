# The Studio: the form designer

A file with a `Page` or `Control` block shows its form beside the code, drawn with the same controls the program will use. The form is designed there with the mouse, and every change is a change of the text. This page shows how.

![The Studio with the sample forms/to-do: the toolbox, the controls and the properties at the left, the code in the middle, the form at the right](../images/studio-designer.png)

## The parts

- **The form**, at the right of the code. It is drawn without its code running. The button at its top right folds it away.
- **The Form view**, at the left: the last icon of the bar at the far left opens it. It has three parts:
  - **Toolbox**: the types of control there are.
  - **Controls**: the controls of the form as a tree, each inside what holds it.
  - **Properties**: the properties of the selected control, and its events.

## Beginning a form

File, New Form… asks for a name and writes an empty `Page` block: at the end of the file in front, or in a new file. New Control… does the same for a `Control` block.

With several blocks in a file, the one the cursor is in is designed.

## Putting controls on it

- **Drag a type** from the toolbox onto the form, to where it shall go. A double click on the type puts it where the selection is.
- **Drag a control** to another place: before or after another, into another container, or into a cell of a `Layout`.
- A control with an exact place (`X`, `Y`) moves by as much as it is dragged, and its edges size it.
- **Delete** removes the selected controls. Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste them.
- The arrow keys go from one control to the next.

Of `Tabs`, the tab in front is drawn. A click on a caption brings another forward.

## Properties and events

Select a control, on the form or in the tree, and the Properties part lists what can be set: type a value, tick a box, choose from a list. Each property you set is a line in the control's block; a property put back to its default leaves the text.

F2 renames the selected control, with every use of its name in the file.

A double click on a control goes to its event procedure in the code, and writes it if it is not there: `btnAdd_Click` for a button, and for other controls the event they are most used for. The events of a control are listed below its properties.

## The text is the form

The designer keeps nothing of its own. What it shows is read from the block, and what you do in it changes the block's lines:

- Every change is one step of undo (Ctrl+Z), like any other edit.
- What you type in the code is drawn a moment later.
- A form can be written by hand, copied from another file, or changed with find and replace, and the designer shows the result.

## Trying it

F5 runs the program. Ctrl+F5 on a file with a `Page` block shows that form alone, with the whole program loaded and no `Main` called: the quick way to try a form that is one of many.

## Where to go from here

- [Running](studio-running.md): what F5 does.
- [A first form](first-form.md) and the pages after it say what the controls do.
- [The forms reference](../reference/forms.md) lists every control with its properties and events.
