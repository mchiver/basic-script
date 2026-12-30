# A first form

A form is a window of a program: boxes to type into, buttons to click, and code that runs when a person does something. In BasicScript a form is written as text, in a `Page` block. This page writes one and runs it.

## The form

Save this as `Hello.bas` in a folder of its own:

```vb forms
Option Explicit

Page Hello
    Title = "Hello"

    TextBox txtName
        Label = "Your name"
        Placeholder = "Type it here"
    End TextBox

    Button btnGreet
        Caption = "Greet"
        Style = "primary"
    End Button

    Label lblGreeting
        Caption = ""
    End Label

    Private greetings As Long

    Sub Page_Load()
        txtName.SetFocus
    End Sub

    Sub btnGreet_Click()
        greetings = greetings + 1
        lblGreeting.Caption = "Hello, " & txtName.Text & "! (greeting " & greetings & ")"
    End Sub
End Page

Sub Main()
    Dim form As New Hello
    form.Show
End Sub
```

## Running it

A program with forms needs something that draws them. Two things do:

- **The Studio.** Open the folder (File, Open Folder) and press F5. The form opens in a window of its own.
- **The Runner**, which is the Studio without the editor. In the folder `editor` of the repository: `npm run runner -- --folder` and the folder of the program.

Type a name, click **Greet**, and the label below says hello. Closing the window ends the program.

![The sample forms/hello-form, a form much like this one, after a click on Greet](../images/form-hello.png)

The command-line runner does not draw forms. An application that runs scripts can draw them in its own page: [Forms in your page](forms-in-your-page.md).

## What the text says

A `Page` block has two parts.

**The first part says what is on the form.** `Title = "Hello"` sets a property of the form itself. Then each control is a block of its own: its type, its name, and its properties.

```vb
TextBox txtName
    Label = "Your name"
End TextBox
```

The controls stand on the form in the order they are written, one below the other.

**The rest is code**, as in a class: variables of the form, and procedures. Each form that is made has its own variables.

## Events

A procedure whose name is a control's name, an underscore, and an event is called when that happens to that control:

- **`btnGreet_Click`** runs when the button is clicked.
- **`Page_Load`** runs when the form is shown. The form itself is `Page` in such names.

A control is used in code by its name: `txtName.Text` is what was typed, and assigning `lblGreeting.Caption` changes what the label says at once.

Events most controls have: `Click`, `DblClick`, `GotFocus`, `LostFocus`, `KeyDown`. A control a person puts a value into also has `Change`. A text box has `Enter`, for the Enter key.

## Showing and closing

A form is an object. `New` makes it, `Show` opens it, and `Close` closes it.

```vb
Dim form As New Hello
form.Show
```

Inside the form's own code, write `Me.Close` to close it.

## The Studio draws it for you

The text is the form, and you never have to write it by hand. In the Studio a file with a `Page` block shows its form beside the code. Controls are dragged from a toolbox and their properties set in a list, and each thing you do there changes the text. A double click on a control writes its event procedure. See [The form designer](studio-designer.md).

## Where to go from here

- [Laying out a form](forms-layout.md): controls side by side, in boxes, on tabs.
- [The forms reference](../reference/forms.md) lists every control with its properties, methods and events.
- [`forms/hello-form`](../../samples/forms/hello-form) is this page as a sample.
