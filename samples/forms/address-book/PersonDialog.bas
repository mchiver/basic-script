' PersonDialog.bas: the form that changes one person. It is shown in front of
' the address book, and says whether it was closed with OK.
Option Explicit

Page PersonDialog
    Title = "Person"

    TextBox txtName
        Label = "Name"
        Required = True
    End TextBox

    Row rowWhere
        Column colTown
            TextBox txtTown
                Label = "Town"
            End TextBox
        End Column
        Column colPhone
            TextBox txtPhone
                Label = "Phone"
            End TextBox
        End Column
    End Row

    DateBox dtbBorn
        Label = "Born"
    End DateBox

    CheckBox chkFriend
        Caption = "A friend"
    End CheckBox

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

    ' Shows the person, waits until the form is closed, and gives back True
    ' when it was closed with OK. Only then is the person changed.
    Public Function Ask(ByVal who As Person, ByVal heading As String) As Boolean
        Title = heading
        txtName.Text = who.Name
        txtTown.Text = who.Town
        txtPhone.Text = who.Phone
        dtbBorn.Value = who.Born
        chkFriend.Value = who.IsFriend
        dtbBorn.Max = Date              ' nobody is born tomorrow

        accepted = False
        Me.Show vbModal                 ' the statement after this runs when the form has closed

        If accepted Then
            who.Name = Trim(txtName.Text)
            who.Town = Trim(txtTown.Text)
            who.Phone = Trim(txtPhone.Text)
            who.Born = dtbBorn.Value
            who.IsFriend = chkFriend.Value
        End If
        Ask = accepted
    End Function

    Sub Page_Load()
        txtName.SetFocus
    End Sub

    Sub btnOK_Click()
        If Not Validate() Then Exit Sub     ' checks every input, and goes to the first that is wrong
        accepted = True
        Me.Close
    End Sub

    Sub btnCancel_Click()
        Me.Close
    End Sub

    ' Enter in the name does what OK does.
    Sub txtName_Enter()
        btnOK_Click
    End Sub
End Page
