Class Item1
    Public Title As String
    Public Sub Register()
        Announce Me
    End Sub
    Public Function Same(ByVal other As Object) As Boolean
        Same = other Is Me
    End Function
End Class
Sub Announce(ByVal x As Item1)
    Debug.Print "registered " & x.Title
End Sub
Dim a As Item1, b As Item1
Set a = New Item1
Set b = New Item1
a.Title = "alpha"
a.Register
Debug.Print a.Same(a)
Debug.Print a.Same(b)
