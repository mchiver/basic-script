# Controls 5: The property grid

Step 5 of "The remaining controls", and the last. When it is done, the palette has one more control, `PropertyGrid`: names and values in a list, each with the editor that fits it, as in the Properties window of Visual Basic. It has the name, properties and events WebStarter has for it, and it shows any object, not only a control.

## What you will see

```basic
Class Customer
    Public Name As String
    Public Credit As Double
    Public Active As Boolean
End Class

Page Home
    TextBox txtName
        Label = "Name"
    End TextBox
    PropertyGrid prgBox
    End PropertyGrid

    Sub Page_Load()
        Set prgBox.Target = txtName          ' a control
    End Sub

    Sub ShowCustomer(who As Customer)
        Set prgBox.Target = who              ' an object of a class of the script
    End Sub

    Sub prgBox_PropertyChanged(name As String, value)
        Debug.Print name; " is now "; value
    End Sub
End Page
```

**What a script has**

- `Target`: the object whose properties are shown and changed. What the user changes in the list, the object has at once. It is one of three things:
  - **a control**: the properties its type declares, in their groups, with their choices, descriptions and usual values;
  - **an object of a class of the script**: its public variables and its properties that take no arguments, with the types they are declared with. One that has only `Property Get` is shown and not changed;
  - **an object a host hands the script**: what it holds that is text, a number, a date, True or False, or a list of those.
- `Properties`: what to show when there is no `Target`, for a program that keeps the values elsewhere. It is a list of objects, each with a `Name` and, as far as it wants, `Value`, `Type`, `Group`, `Choices`, `Editor`, `Description`, `IsSet`, `IsMixed`, `Text`, `IsFixed`, `Error` and `CanReset`. The list then only says what the user wants, and waits for a new list.
- `Refresh`, which every control has, reads the values again. A control says when it changes, so its list follows by itself; any other object does not, and the list shows it as it was when `Target` was set, when the user last changed something, or at the last `Refresh`.
- Events: `PropertyChanged(name, value)` when the user gave a property another value; `PropertyReset(name)` when the user set one back to its usual value; `PropertyOpened(name)` when the user clicked a value that cannot be changed here.

**What the user does**

- Sees the properties, those of a control under the headings of their groups.
- Changes a value with the editor that fits it: a tick box for True or False, a list for choices, a box of several lines for a list or a long text, a box of one line for the rest. Enter takes what was typed, Escape leaves it. What cannot be a value of the property is said under it.
- Sets a property of a control that is not at its usual value back with the button beside it.
- Reads at the bottom what the chosen property is for.

**In the Studio**

- `PropertyGrid` is in the toolbox. A new one is named `prg1`.
- The drawn form shows it empty, since `Target` is set by a script.
- Completion, tips and the marking of mistakes know it.

## How it is built

- **The engine learns one thing**: a `Runtime` says which public members an object of a script has, each with its kind and its declared type. Today a host can read, assign and call a member by name, and cannot list them. Any host can use it; it comes with its tests and its place in the docs.
- **The type** comes over from WebStarter's `plugins/page.properties.js` into `forms/palette.js`. What it lists is found in three ways, one for each kind of target; the forms runtime asks its `Runtime` about objects of the script.
- **How it is drawn** is written new in `forms/view.js` and `forms/forms.css`, with plain HTML. As in WebStarter a line stays the same while its value changes, so that the cursor stays where the user is typing.
- **`docs/forms.md`** gains it, and **`forms/gallery.html`** shows it with a control beside it as its `Target`.

It is built in two parts, with a note to you between them: first the engine's addition and what the list holds for each kind of target; then how it is drawn and the Studio. There is one build log, at the end.

## What stays as it is

- The Studio's own list of properties in the designer. It writes lines of text, not properties of an object that runs.
- No dependency.

## Not in this step

- **Methods and events in a list of properties.** The owner's thought, 2026-12-27: a list could also show the functions of an object that take no arguments, each with a `...` button that calls it, and the events of the object with the procedure that handles each. On second thought this belongs to the Studio's own list in the designer, not to this control. It is not built here, and is a matter for a plan of its own.
- Editors beyond WebStarter's four: colours, fonts, dates with a calendar, files.
- Showing the properties of several objects at once. A program that wants that gives `Properties` itself, with `IsMixed`.
- Properties of an object of the script that take arguments, and members that are themselves objects. They are left out of the list.

## Decided by the agent

- **A property of a script's object is read and assigned by running the script's own `Property Get` and `Property Let`**, so the list shows such values a moment after the rest. An error in one is said under its line.
- **An object of the script has no usual values**, so its lines have no button to set them back. Neither has an object from a host.
- **Height.** In a cell of a `Layout` the list fills the cell and scrolls. Where controls follow each other it is as high as its lines need.
- No new dependency. The engine gains a method, so the version would step to 0.1.3 when this is published; that is asked when it is accepted.

## How it is checked

- Root `npm test`: the engine's list of members, for fields, properties, methods, private members and inherited ones; the entries of each kind of target, with what is left out; a change and a reset reaching the object; a value refused said as the entry's error; `Properties` and what it refuses; the events; `Refresh`.
- `npm run test:browser`: the list drawn in groups; each of the four editors changing a value; Enter and Escape; a wrong value said; the reset button; the description of the chosen property; an object of a script's class shown and changed; a control that is not enabled; light and dark.
- `editor` `npm test`: a property grid from the toolbox, and a program with one run with F5 that changes a control through it.
- By hand: `forms/gallery.html`.
- The whole suites once at the end.
