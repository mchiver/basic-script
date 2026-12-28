# Forms 1: The controls

Step 1 of "Forms in the Studio". It makes the forms runtime's first part: what a control is, and the default palette. When it is done, a form written as text is no longer a mistake in the Studio, completion knows the controls, and a program with forms can be created and driven where there is no screen. Nothing is drawn yet.

## What you will see

- In the Studio, with no application connected: a `Page` or `Control` block is no longer underlined. Inside one, completion offers the controls that fit where the cursor is (in a Row, a Column), and after `btnSave.` it offers `Caption`, `Enabled` and the rest, with their help.
- A property that does not exist, or a value that is not one of a property's choices, is a mistake where it can be told from the text.
- No new view, no form on screen.

## What is brought over from WebStarter

- **What a control is.** A control, a container that holds others, an input; how a type declares its properties, methods and events; names unique on a form; a Composite as a naming scope of its own. In WebStarter this is free of drawing but tied to WebStarter's kernel in three places (its list of interfaces, its small helpers, its shell). Those ties are cut; what the model needs of them comes with it.
- **Where a control sits.** Cell, X, Y, Width and Height, and the Layout that reads them.
- **The fourteen types**, with their names, properties, methods, events, descriptions, and what each says for a designer (its group, what it may hold, where it may be put, its usual event and property): Panel, Row, Column, Composite, Layout, Label, TextBox, NumberBox, DateBox, Button, CheckBox, ComboBox, ListBox, Alert.
- **The form itself**: `FormPage`, the type a `Page` block stands on, with Title, ShowTitle, Show, Close, Load and Unload. A `Control` block stands on Composite and becomes a type that forms can hold.
- **WebStarter's tests** of these, as far as they apply.

WebStarter is meant to drop its own controls for these some day. So the controls keep their names, properties and events exactly as WebStarter has them, and a form written for one reads the same in the other. Every difference is listed in the build log.

## What is left behind

- How each control is drawn: the AngularJS templates and the Bootstrap classes.
- What belongs to WebStarter's shell: a page listed in the menu (`InMenu`), the error page, one page shown at a time under the name `Page.Home`.
- WebStarter's plugins and facilities.

## How a program gets forms

A program that wants forms makes a forms runtime, and the forms runtime makes its `Runtime`. The options are those of a `Runtime`. The engine's files are not changed.

```js
const BasicScript = require('@mchiver/basic-script');
const forms = require('@mchiver/basic-script/forms').create();
const runtime = forms.runtime({ maxSteps: 1000000 });
```

In a browser, the forms runtime's files are loaded with script tags after the engine's.

## Where it lives

A folder `forms/` at the root, beside `engine/`, written as the engine is: plain script files, no dependency, no build step, loaded by script tags in a browser and through one file under Node. It enters the package's list of files. The version does not change in this step and nothing is published.

## How the Studio knows the palette

The Studio asks the forms runtime what its controls are, in the form the language service already takes, and always knows them: alone, and with an application connected. It also uses the forms runtime when it checks a program, so that a form is checked against the real controls.

## Not in this step: drawing

Drawing the controls with plain HTML is the larger half of the work on controls. It is the next step, "Forms 2: The controls are drawn", a Subplan of its own.

## Decided by the agent

- The type a `Page` block stands on keeps WebStarter's name, `FormPage`.
- A form made where there is no screen works as far as its code goes: its controls exist, properties can be read and set, events can be raised. Only showing it needs a place. The tests of this step use that.
- When a form is created and how a script reaches it by name (`Home.Show`) is settled in the step that runs forms. In this step a form is created with `New`, or by the host.
- The rule in the Studio's language service that lists a program's pages under a host's `Page` name is WebStarter's, and goes. The other things it knows of a control type (whether it is a form, what it may hold, where it may be put) stay: they are declared, not fixed names.
- With an application connected that has no forms runtime, a form is not underlined in the Studio and is refused when the application runs it, with the message the parent plan asks for.
- The measures a designer needs to know (Cell, X, Y, Width, Height) are declared by the Layout type, not known by name elsewhere.
- One forms runtime serves one `Runtime`. What the program gives its `Runtime` still counts beside the forms.
- In the Studio, a property line of a `Page` or `Control` block itself is checked as the lines of its controls are.
- `docs/forms.md` is in the package's list of files.
- A short document says how a program turns forms on and lists the palette: `docs/forms.md`. The language reference changes only where it says that forms need a host that draws them.

## How it is checked

- At the root, under Node: the model and the palette (WebStarter's tests brought over); a `Page` block created through the engine with its property lines, nested controls and event procedures; a `Control` block used on a form; a form refused with a clear message when there is no forms runtime.
- In `editor`: a file with a `Page` block has no problems; completion inside the block and after a control's name; a wrong property is a problem.
- The whole suites once at the end, root and `editor`.
