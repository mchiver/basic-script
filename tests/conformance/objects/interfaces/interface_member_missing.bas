Interface IShape
    Function Area() As Double
    Sub Draw()
End Interface

Class Square
    Implements IShape
    Public Function Area() As Double
    End Function
End Class
