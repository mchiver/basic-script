Class Button
    Public Caption As String
    Public Event Click()
    Public Sub Press()
        RaiseEvent Click
    End Sub
End Class

Class Dialog
    Private WithEvents okButton As Button
    Private WithEvents cancelButton As Button
    Public Result As String
    Public Sub New()
        Set okButton = New Button
        Set cancelButton = New Button
    End Sub
    Public Property Get Ok() As Button
        Set Ok = okButton
    End Property
    Public Property Get Cancel() As Button
        Set Cancel = cancelButton
    End Property
    Private Sub okButton_Click()
        Result = Result & "ok "
    End Sub
    Private Sub cancelButton_Click()
        Result = Result & "cancel "
    End Sub
End Class

Dim one As New Dialog, two As New Dialog
one.Ok.Press
two.Cancel.Press
one.Cancel.Press
one.Ok.Press
Debug.Print "one: " & one.Result
Debug.Print "two: " & two.Result
