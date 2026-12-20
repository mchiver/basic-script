Class Worker
    Private Function Twice(ByVal n As Long) As Long
        Twice = n * 2
    End Function
    Public Function Quad(ByVal n As Long) As Long
        Quad = Twice(Twice(n))
    End Function
End Class
Dim w
Set w = New Worker
Debug.Print w.Quad(3)
Debug.Print w.Twice(3)
