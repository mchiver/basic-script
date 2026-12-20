Class Scope1
    Public Size As Long
    Public Sub Resize(ByVal size As Long)
        Debug.Print "param " & size & ", member " & Me.Size
        Me.Size = size
        size = 0
    End Sub
End Class
Dim s As Scope1
Set s = New Scope1
s.Size = 1
s.Resize 8
Debug.Print s.Size
