Class Scope1
    Public Size As Long
    Public Sub Show1()
        Dim Size As Long
        Size = 99
        Debug.Print "local " & Size
        Debug.Print "member " & Me.Size
    End Sub
End Class
Dim s As Scope1
Set s = New Scope1
s.Size = 1
s.Show1
Debug.Print s.Size
