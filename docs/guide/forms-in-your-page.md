# Forms in your page

A script can describe a form: a `Page` block with text boxes, buttons, lists and tables, and procedures for their events. The forms runtime draws such a form in a place of a web page, with plain HTML, and brings what a person does to the script. This page is for the host that gives the place. [The forms reference](../reference/forms.md) lists the controls.

## What the page loads

After the nine files of the engine, the five of the forms runtime, in this order, and its style sheet. In a project that took the package from npm they are in `node_modules/@mchiver/basic-script/forms`.

```html
<link rel="stylesheet" href="forms/forms.css">

<script src="forms/model.js"></script>
<script src="forms/palette.js"></script>
<script src="forms/grid.js"></script>
<script src="forms/view.js"></script>
<script src="forms/forms.js"></script>
```

The forms runtime is then `BasicScript.forms`.

## A place for each form

The page gives the forms runtime one thing: a place for a form, an element of the page. It is asked when a form is shown.

```html
<div id="place"></div>
```

```js
const forms = BasicScript.forms.create({
  place: function (form) { return document.getElementById('place'); }
});

// The runtime is made by the forms runtime, so that Page blocks have their controls.
// The options are those of any runtime.
const runtime = forms.runtime({
  maxSteps: 1000000,
  globals: { Shop: Shop },
  host: { print: function (line) { console.log(line); } }
});
```

- **`place(form)`** returns the element a form is drawn in. A page with several forms gives each its own, by looking at the form it is asked about. Where it returns nothing, the form is not drawn.
- **`forms.runtime(options)`** takes the place of `new BasicScript.Runtime(options)`. Everything else is as for any host: `globals`, limits, `host.print`, the gate.
- **`shown(form, isModal)`** and **`closed(form)`**, given beside `place`, are called after a form is shown and when one has closed.

A program with a `Page` block that is run by a runtime made without the forms runtime is refused when it is linked.

## Showing a form

A script shows its own forms, with `Show`. A page that decides itself which form is shown, and when, makes the form and shows it:

```js
runtime.load(BasicScript.compile(source, { name: 'Booking.bas' }));
await runtime.run();

// New Booking, then Show.
const booking = runtime.hostObjectOf(await runtime.create('Booking', []));
booking.Show();
```

`runtime.create` gives the script's object; `runtime.hostObjectOf` gives the form behind it, with `Show` and `Close` and the form's properties.

## When an event procedure fails

A procedure that runs because a person clicked has nobody to throw to. The forms runtime tells such errors to whoever listens:

```js
forms.controls.on('error', function (error) {
  status.textContent = 'The script failed: ' + error.message;
});
```

With nobody listening they go to the console. `forms.controls.on` also tells of `show` and `close` (a form), `change` (a control and the property), `event`, `focus` and `scroll`.

## The look

The look is `forms/forms.css`: plain, and light or dark as the computer is set. An element around the form with `data-theme="light"` or `data-theme="dark"` decides instead. Every rule of it is under the class of a form's element, `bs-form`, so the page and the form do not restyle each other. Its colours are variables that a page may set on `.bs-form`.

## Without a page

Under Node, where there is no place, a form still exists and works as far as its code goes: its controls are there, their properties can be read and set, their events can be raised, and its event procedures run. That is how forms are tested without a browser.

```vb file=Greeting.bas
Option Explicit

Page Greeting
    Title = "Greeting"
    TextBox txtName
    End TextBox
    Button btnGreet
        Caption = "Greet"
    End Button
    Label lblSaid
    End Label

    Sub btnGreet_Click()
        lblSaid.Caption = "Hello, " & txtName.Text & "!"
    End Sub
End Page
```

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');
const forms = require('@mchiver/basic-script/forms').create();

async function main() {
  const runtime = forms.runtime({ maxSteps: 100000 });
  runtime.load(BasicScript.compile(fs.readFileSync('Greeting.bas', 'utf8'), { name: 'Greeting.bas' }));
  await runtime.run();

  const form = runtime.hostObjectOf(await runtime.create('Greeting', []));
  form.Show();
  console.log('The form "' + form.Title + '" is open: ' + forms.controls.isOpen(form));

  // What a person would do: type a name, and click the button.
  form.txtName.Text = 'Ada';
  await form.btnGreet.fireAndWait('Click');
  console.log(form.lblSaid.Caption);
}

main();
```

```text
The form "Greeting" is open: true
Hello, Ada!
```

A control of the form is a member of it by its name, and its properties are members of the control. `control.fireAndWait(event)` raises one of its events, and resolves when the procedures for it have finished.

## With the Studio

A host whose runtime was made by `forms.runtime(options)` needs to say nothing more to the Studio. The connection tells the Studio that the host has forms. The Studio then lets its user lay the forms out with the mouse, and shows the runs that their event procedures start. The host goes on drawing its forms itself, in the places it gives, and while the Studio holds a run the host's forms take no clicks.

## Samples

- [`hosts/page-with-forms`](../../samples/hosts/page-with-forms): a page of a bicycle hire. The heading and the list of bookings are the page's; the form that is filled in is a script's.
- The samples under [`forms/`](../../samples/forms) are programs with forms, from a first form to an address book.
