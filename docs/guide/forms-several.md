# Several forms

A program can have many forms: a main one, and others it opens. This page shows a form that opens another and waits for it, how the two hand values to each other, and how a piece of a form is written once and used many times.

## A dialog

A dialog is a form shown in front of another, which cannot be used until the dialog is closed. `Show vbModal` does that: the statement after it runs when the form has closed.

A form is a class, so it can have procedures of its own. The dialog below has one, `Ask`, that fills its inputs, shows itself, waits, and gives back whether it was closed with OK.

```vb file=NameDialog.bas
Option Explicit

Page NameDialog
    Title = "Name"

    TextBox txtName
        Label = "Name"
        Required = True
    End TextBox

    Row rowButtons
        Column colOK
            Width = 2
            Button btnOK
                Caption = "OK"
                Style = "primary"
            End Button
        End Column
        Column colCancel
            Width = 2
            Button btnCancel
                Caption = "Cancel"
                Style = "secondary"
            End Button
        End Column
    End Row

    Private accepted As Boolean

    ' Shows the name, waits until the form is closed, and gives back True
    ' when it was closed with OK. The name is then in Answer.
    Public Function Ask(ByVal name As String) As Boolean
        txtName.Text = name
        accepted = False
        Me.Show vbModal
        Ask = accepted
    End Function

    Public Property Get Answer() As String
        Answer = Trim(txtName.Text)
    End Property

    Sub btnOK_Click()
        If Not Validate() Then Exit Sub
        accepted = True
        Me.Close
    End Sub

    Sub btnCancel_Click()
        Me.Close
    End Sub
End Page
```

The main form makes the dialog, asks, and uses the answer:

```vb forms with=NameDialog.bas
Option Explicit

Page Greeter
    Title = "Greeter"

    Label lblName
        Caption = "Hello, stranger."
    End Label
    Button btnChange
        Caption = "Change the name..."
    End Button

    Private known As String

    Sub btnChange_Click()
        Dim dialog As New NameDialog
        If dialog.Ask(known) Then
            known = dialog.Answer
            lblName.Caption = "Hello, " & known & "."
        End If
    End Sub
End Page

Sub Main()
    Dim form As New Greeter
    form.Show
End Sub
```

- **`Me.Show vbModal`** waits. When the dialog has closed, its object is still there, with its controls and what was typed, to be asked.
- **`Me.Close`** closes the form from its own code.
- A form talks to another through public procedures and properties, as any two objects do. The main form never touches the dialog's controls.

Without `vbModal`, `Show` opens the form and goes on at once, and both forms can be used.

## When the program ends

In the Studio and the Runner each form has a window. The program ends when `Main` has returned and the last form is closed.

## A control of your own

A `Control` block makes a new type of control out of others. What is inside belongs to it and not to the form, so it can stand on a form twice without its names clashing. It can have properties, procedures and events of its own.

```vb file=AddressBox.bas
Option Explicit

Control AddressBox
    TextBox txtStreet
        Label = "Street"
    End TextBox
    TextBox txtTown
        Label = "Town"
    End TextBox

    Public Event Changed()

    Public Property Get Text() As String
        Text = txtStreet.Text & ", " & txtTown.Text
    End Property

    Public Sub Fill(ByVal street As String, ByVal town As String)
        txtStreet.Text = street
        txtTown.Text = town
    End Sub

    Sub txtStreet_Change()
        RaiseEvent Changed
    End Sub

    Sub txtTown_Change()
        RaiseEvent Changed
    End Sub
End Control
```

```vb forms with=AddressBox.bas
Option Explicit

Page Customer
    Title = "Customer"

    Panel pnlHome
        Caption = "Home"
        AddressBox addrHome
        End AddressBox
    End Panel

    Panel pnlWork
        Caption = "Work"
        AddressBox addrWork
        End AddressBox
    End Panel

    Label lblSaid
        Caption = ""
    End Label

    Sub Page_Load()
        addrHome.Fill "1 Mill Lane", "Ashby"
    End Sub

    Sub addrHome_Changed()
        lblSaid.Caption = "Home: " & addrHome.Text
    End Sub

    Sub addrWork_Changed()
        lblSaid.Caption = "Work: " & addrWork.Text
    End Sub
End Page

Sub Main()
    Dim form As New Customer
    form.Show
End Sub
```

The form uses `AddressBox` like any control: it writes it in its first part, calls its procedures, and hears its event as `addrHome_Changed`.

## Controls added while the program runs

A form, and any container, can be given controls by code: `Add(type, name)` makes one, and `Remove name` takes it away. A control added this way is reached through the form, as `Me.lblNote`, since its name is not in the text.

```vb forms
Option Explicit

Page Notes
    Title = "Notes"

    Button btnAdd
        Caption = "Add a note"
    End Button
    Panel pnlNotes
    End Panel

    Private count As Long

    Sub btnAdd_Click()
        Dim note As Object
        count = count + 1
        Set note = pnlNotes.Add("Label", "lblNote" & count)
        note.Caption = "Note " & count
    End Sub
End Page
```

## Where to go from here

- [The forms reference](../reference/forms.md) has every control.
- [`forms/settings`](../../samples/forms/settings) and [`forms/address-book`](../../samples/forms/address-book) open dialogs; [`forms/address-box`](../../samples/forms/address-box) is a control of its own; [`forms/tic-tac-toe`](../../samples/forms/tic-tac-toe) and [`forms/to-do`](../../samples/forms/to-do) add controls by code.
