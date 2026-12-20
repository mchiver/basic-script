Class Blank
    Public Made As Boolean
    Public Sub New()
        Made = True
        Debug.Print "created"
    End Sub
End Class
Class Plain
    Public Tag As String
End Class
Dim a As Blank, b As Blank, p As Plain
Set a = New Blank
Set b = New Blank()
Debug.Print a.Made & " " & b.Made
Set p = New Plain
p.Tag = "t"
Debug.Print p.Tag
