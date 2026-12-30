# Inputs and checks

An input is a control a person puts a value into: a text box, a number box, a date box, a tick box, a list. This page shows them, and how a form checks what was put in before it uses it.

![The dialog of the sample forms/settings: a text box that must be filled and a number box, on the first of three tabs](../images/form-options.png)

## The inputs

```vb forms
Option Explicit

Page Booking
    Title = "Booking"

    TextBox txtName
        Label = "Name"
        Required = True
    End TextBox

    NumberBox nbxPeople
        Label = "People"
        Min = 1
        Max = 12
        Value = 2
    End NumberBox

    DateBox dtbDay
        Label = "Day"
        Required = True
    End DateBox

    ComboBox cboRoom
        Label = "Room"
    End ComboBox

    CheckBox chkBreakfast
        Caption = "With breakfast"
    End CheckBox

    TextBox txtNotes
        Label = "Notes"
        Multiline = True
        Rows = 3
    End TextBox

    Button btnBook
        Caption = "Book"
        Style = "primary"
    End Button

    Alert altSaid
        Text = ""
        Visible = False
    End Alert

    Sub Page_Load()
        cboRoom.List = Array("Garden", "Tower", "Cellar")
        cboRoom.ListIndex = 0
        dtbDay.Min = Date
    End Sub

    Sub btnBook_Click()
        If Not Validate() Then Exit Sub
        altSaid.Text = txtName.Text & ": " & nbxPeople.Value & " in the " & cboRoom.Text & " room on " & Format(dtbDay.Value, "d mmmm")
        altSaid.Visible = True
    End Sub
End Page
```

| Control | A person | A script reads |
| --- | --- | --- |
| `TextBox` | types text; with `Multiline` several lines | `Text` |
| `NumberBox` | types a number, between `Min` and `Max`, with `Decimals` | `Value` |
| `DateBox` | types or picks a date, between `Min` and `Max` | `Value` |
| `CheckBox` | ticks | `Value`, True or False |
| `ComboBox` | chooses one item of a drop-down list | `Text`, `ListIndex` |
| `ListBox` | chooses one item of a list that is all shown | `Text`, `ListIndex` |

Every input has `Value`. A `Label` property puts a word above the input.

## Lists

The items of a `ComboBox` and a `ListBox` are set in code: `List` takes an array, and `AddItem`, `RemoveItem` and `Clear` change it. `ListIndex` is the place of the chosen item, counted from 0, and -1 when nothing is chosen. `ListCount` is how many there are.

## When a value changes

Every input raises `Change` when a person changes it. That is the place to keep a form in step with itself:

```vb forms
Option Explicit

Page Price
    Title = "Price"

    NumberBox nbxNights
        Label = "Nights"
        Min = 1
        Value = 1
    End NumberBox
    CheckBox chkBreakfast
        Caption = "With breakfast"
    End CheckBox
    Label lblTotal
        Caption = ""
    End Label

    Private Sub Work()
        Dim perNight As Double
        perNight = 80
        If chkBreakfast.Value Then perNight = perNight + 12
        lblTotal.Caption = "Total: " & Format(nbxNights.Value * perNight, "0.00")
    End Sub

    Sub Page_Load()
        Work
    End Sub

    Sub nbxNights_Change()
        Work
    End Sub

    Sub chkBreakfast_Change()
        Work
    End Sub
End Page
```

What a script assigns raises no `Change`: only what a person does.

## Checks that are stated

Some checks are properties:

- **`Required = True`**: the input must not be empty.
- **`Min` and `Max`** of a `NumberBox` and a `DateBox`.

An input is checked when a person leaves it after changing it. What is wrong is marked, and said beside the input.

## Checks of your own

For a rule of the program's own, write a procedure for the input's `Validating` event. It says what is wrong by setting the input's `Error`; an empty `Error` means the value is good.

```vb forms
Option Explicit

Page SignUp
    Title = "Sign up"

    TextBox txtEmail
        Label = "E-mail"
        Required = True
    End TextBox
    TextBox txtPassword
        Label = "Password"
        Password = True
    End TextBox
    Button btnOK
        Caption = "Sign up"
    End Button
    Label lblSaid
        Caption = ""
    End Label

    Sub txtEmail_Validating()
        txtEmail.Error = ""
        If InStr(txtEmail.Text, "@") = 0 Then txtEmail.Error = "An address has an @ in it."
    End Sub

    Sub txtPassword_Validating()
        txtPassword.Error = ""
        If Len(txtPassword.Text) < 8 Then txtPassword.Error = "At least eight characters."
    End Sub

    Sub btnOK_Click()
        If Not Validate() Then Exit Sub
        lblSaid.Caption = "Welcome, " & txtEmail.Text
    End Sub
End Page
```

## Checking the whole form

`Validate()` of a form checks every input on it, the stated checks and your own, and goes to the first that is wrong. It gives back True when all is good. Call it before the form's values are used, as `btnOK_Click` does above. A container has `Validate()` too, for the inputs inside it.

## Other properties every input has

- **`Locked`**: the value is shown and cannot be changed.
- **`Modified`**: whether a person changed it since it was last set.
- **`Reset`**: puts back the value it had.

## Where to go from here

- [Tables and grids](forms-tables.md): many values in rows and columns.
- [`forms/to-do`](../../samples/forms/to-do) and [`forms/settings`](../../samples/forms/settings) are programs built of inputs and checks.
