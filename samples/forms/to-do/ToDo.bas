' ToDo.bas: a list of things to do. Each thing is a tick box the program makes
' while it runs; "Tidy up" moves the ticked ones to the list of what is done.
Option Explicit

Page ToDo
    Title = "To do"

    Row rowNew
        Column colText
            Width = 9                       ' in twelfths of the row
            TextBox txtNew
                Placeholder = "Something to do"
            End TextBox
        End Column
        Column colAdd
            Width = 3
            Button btnAdd
                Caption = "Add"
                Style = "primary"
            End Button
        End Column
    End Row

    Panel pnlOpen
        Caption = "To do"
        Border = True
    End Panel

    Button btnTidy
        Caption = "Tidy up"
        Enabled = False
    End Button

    Panel pnlDone
        Caption = "Done"
        Border = True
        ListBox lstDone
        End ListBox
        Button btnForget
            Caption = "Forget"
            Enabled = False
        End Button
    End Panel

    Private made As Long                    ' how many tick boxes were ever made: for their names

    Sub Page_Load()
        AddThing "Read the samples"
        AddThing "Write a form"
        txtNew.SetFocus
    End Sub

    Sub btnAdd_Click()
        AddNew
    End Sub

    Sub txtNew_Enter()
        AddNew
    End Sub

    Private Sub AddNew()
        If Trim(txtNew.Text) = "" Then Exit Sub
        AddThing Trim(txtNew.Text)
        txtNew.Text = ""
        txtNew.SetFocus
    End Sub

    ' A container makes a control with Add: the type, and a name no other control of the form has.
    Private Sub AddThing(ByVal text As String)
        Dim box As Object
        made = made + 1
        Set box = pnlOpen.Add("CheckBox", "chkThing" & made)
        box.Caption = text
        btnTidy.Enabled = True
    End Sub

    ' Controls is what a container holds. The ticked boxes are collected first and
    ' removed afterwards, so that the list is not changed while it is walked.
    Sub btnTidy_Click()
        Dim box, ticked As New Collection, name
        For Each box In pnlOpen.Controls
            If box.Value = True Then
                lstDone.AddItem box.Caption
                ticked.Add box.Name
            End If
        Next
        For Each name In ticked
            pnlOpen.Remove name
        Next
        btnTidy.Enabled = UBound(pnlOpen.Controls) >= 0
        btnForget.Enabled = lstDone.ListCount > 0
        Title = "To do (" & UBound(pnlOpen.Controls) + 1 & ")"
    End Sub

    Sub btnForget_Click()
        lstDone.Clear
        btnForget.Enabled = False
    End Sub
End Page

Sub Main()
    Dim form As New ToDo
    form.Show
End Sub
