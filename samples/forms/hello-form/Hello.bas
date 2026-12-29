' Hello.bas: a first form. A box for a name, a button, and a greeting.
Option Explicit

' A Page block is a form. Its first part says which controls it holds;
' the rest is the code of the form, as in a class.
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

    Private greetings As Long            ' a variable of the form: each form has its own

    ' The form itself is "Page" in the names of its event procedures. Load is raised by Show.
    Sub Page_Load()
        txtName.SetFocus
    End Sub

    ' controlName_Event: called when the button is clicked.
    Sub btnGreet_Click()
        Greet
    End Sub

    ' Enter in the box does the same as the button.
    Sub txtName_Enter()
        Greet
    End Sub

    Private Sub Greet()
        If Trim(txtName.Text) = "" Then
            lblGreeting.Caption = "Hello! What is your name?"
        Else
            lblGreeting.Caption = "Hello, " & Trim(txtName.Text) & "!"
        End If
        greetings = greetings + 1
        Title = "Hello (" & greetings & ")"
        Debug.Print lblGreeting.Caption
    End Sub
End Page

' A form is made with New and shown from outside.
Sub Main()
    Dim form As New Hello
    form.Show
End Sub
