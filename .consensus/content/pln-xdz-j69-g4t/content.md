# Forms 2: The controls are drawn

Step 2 of "Forms in the Studio". It makes the forms runtime's second part: what puts a form on screen. When it is done, the form and the fourteen controls of the palette are drawn with plain HTML in a place they are given, and what a person does on them reaches the form's code. The Studio and the Runner do not show forms yet; that is steps 3 and 4.

## What you will see

- A page you open in a browser, straight from the folder, with no server: every control of the palette, drawn, each with its main properties to change and its events listed as they are raised. This is how you look at the controls in this step.
- On that page, a working form: a `Page` block with a text box, a list, a button and a `Control` block, whose event procedures run when you type and click.
- Nothing new in the Studio or the Runner.

## What is drawn

- **The form**: its title, shown or not (`ShowTitle`), and its controls.
- **The containers**: Panel (caption, border), Row and Column (side by side, widths in twelfths, wrapping when narrow), Composite, and Layout (columns and rows with sizes in pixels, shares, percent and `auto`; a control in a cell or a range of cells, or at an exact place with X, Y, Width, Height; `Stack`).
- **The controls**: Label, TextBox (one line, several lines, password, placeholder), NumberBox (decimals, increment, number format), DateBox, Button, CheckBox, ComboBox, ListBox, Alert.
- **What every control has**: Visible, Enabled, ToolTip, TabStop, the keyboard focus, and for an input its label, Locked, Required and its Error shown beside it.
- **Styles**: the style names WebStarter has (`primary`, `secondary`, `success`, `danger` and the rest, on Button, Label and Alert) are drawn as colours of the stylesheet.
- **The look**: a plain look of today, of BasicScript's own: light or dark as the computer is set. It is one stylesheet, and a form does not change when the look does.

## How it stays in step

- A property set by a script is seen at once: only the control that changed is drawn again.
- What a person does goes to the control: typing sets its value and raises `Change`; a click, a double click, a key, getting and losing the focus raise their events; leaving an input that was changed checks it (`Validating`, `Required`, the limits of a NumberBox and a DateBox).
- `SetFocus` and `ScrollIntoView` do what they say. Adding and removing controls while the program runs is drawn.
- Tab goes through the controls in the order they are written, passing those with `TabStop = False`.

## How a form gets its place

Whoever runs the program gives the forms runtime one thing: a place for each form.

```js
const forms = BasicScript.forms.create({
  place: function (form) { return document.getElementById('forms'); }
});
```

`Show` draws the form in its place and `Close` takes it away. With no place given, a form works as far as its code goes, as it does today. Windows, and a form shown modal, come with step 4; this step needs only an element of a page.

A form can also be drawn without being shown and without its code: that is what the design view of step 3 will use. Whoever draws it can ask where each control is on the screen.

## Where it lives

In `forms/`, as the rest of the forms runtime: one more plain script file that draws, and one stylesheet, `forms/forms.css`, which the page links. No library, no build step. The file loads under Node too, where it does nothing until it is given a place. The page of controls is `forms/gallery.html`. All of it enters the package. The version does not change in this step and nothing is published.

## Not in this step

- Windows for forms, modal forms, forms in the Studio and the Runner (step 4).
- The design view (step 3).
- WebStarter's larger controls, menus, dialogs.

## Decided by the agent

- A DateBox uses the browser's own date field and calendar.
- A ComboBox and a ListBox use the browser's own list controls.
- The stylesheet keeps every rule under one class of the form's element, so that a host's page and a form do not restyle each other.
- Sizes and places of a Layout are set through the element's style from script, which the Studio's and the Runner's content rules allow; the stylesheet itself is a file, never written into the page.
- Drawing is checked in a real browser, with the tests the repository already has for one (`npm run test:browser`). WebStarter's browser tests of layout and input are brought over as far as they apply.
- `InDesignTime` is true for a form drawn without its code.

## How it is checked

- `npm run test:browser`: each control drawn with its properties; a property changed by a script seen on screen; typing, clicking, keys and focus reaching the control and its event procedures; checking on leaving an input; the Layout's cells, ranges and exact places; Row and Column widths; controls added and removed while running; a form drawn in a place and taken away by `Close`; a form drawn without its code.
- Root `npm test`: the forms runtime still loads and works under Node with the drawing file present and no place given.
- By hand: the page of controls, in light and in dark.
- The whole suites once at the end, root and `editor`.
