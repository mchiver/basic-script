Class Tool
    Public Sub Take(ByVal a As Long, ByVal b As Long)
        Debug.Print "took " & a & " " & b
    End Sub
End Class
Dim t As Object
Set t = New Tool
t.Take 1, 2
t.Take 1
Debug.Print "not reached"
