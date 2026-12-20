Class Tool
    Public Sub Take(ByVal a As Long)
        Debug.Print "took " & a
    End Sub
End Class
Dim t As Object
Set t = New Tool
t.Take 1
t.Take 1, 2
Debug.Print "not reached"
