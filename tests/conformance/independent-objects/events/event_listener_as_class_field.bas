Class Button
    Public Caption As String
    Public Event Click(ByVal x As Long)
    Public Sub Press(ByVal x As Long)
        RaiseEvent Click(x)
    End Sub
End Class
Class Form1
    Private WithEvents okButton As Button
    Public Clicks As Long
    Public Sub Attach(ByVal b As Button)
        Set okButton = b
    End Sub
    Private Sub okButton_Click(ByVal x As Long)
        Clicks = Clicks + 1
        Debug.Print TypeName(Me) & " got click " & x & " from " & okButton.Caption
    End Sub
End Class
Dim b As Button, f As Form1
Set b = New Button
b.Caption = "OK"
Set f = New Form1
b.Press 1
f.Attach b
b.Press 2
b.Press 3
Debug.Print f.Clicks
