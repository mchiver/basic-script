Interface IShape
    Function Area() As Double
    Sub Draw()
End Interface
Class Square
    Implements IShape
    Public Function Area() As Double
        Area = 4
    End Function
End Class
Debug.Print "never printed"
