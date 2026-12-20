Class Maths
    Public Function Square(ByVal n As Long) As Long
        Square = n * n
    End Function
    Public Function SumSquares(ByVal a As Long, ByVal b As Long) As Long
        SumSquares = Square(a) + Me.Square(b)
    End Function
    Public Function Fact(ByVal n As Long) As Long
        If n <= 1 Then
            Fact = 1
        Else
            Fact = n * Fact(n - 1)
        End If
    End Function
End Class
Dim m As Maths
Set m = New Maths
Debug.Print m.SumSquares(3, 4)
Debug.Print m.Fact(5)
