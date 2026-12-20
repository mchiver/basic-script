Class Point
    Public X As Long
    Public Sub New(Optional ByVal x As Long = 1)
        Me.X = x
    End Sub
    Public Function Plus(ByVal other As Point) As Point
        Set Plus = New Point(X + other.X)
    End Function
End Class
Function XOf(ByVal p As Point) As Long
    XOf = p.X
End Function
Debug.Print XOf(New Point(5))
Debug.Print XOf(New Point)
Debug.Print XOf(New Point(2).Plus(New Point(40)))
Dim c As New Collection
c.Add New Point(7)
c.Add New Point
Debug.Print c(1).X + c(2).X
