Dim p As New Pair(3, 4)
Debug.Print p.Sum(); Make().Sum()

Function Make() As Pair
    Set Make = New Pair(10, 20)
End Function

Class Pair
    Private a, b
    Public Sub New(ByVal first, ByVal second)
        a = first
        b = second
    End Sub
    Public Function Sum()
        Sum = a + b
    End Function
End Class
