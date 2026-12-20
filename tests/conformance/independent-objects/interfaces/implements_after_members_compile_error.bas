Interface IShape
    Function Area() As Double
End Interface
Class Square
    Public Function Area() As Double
        Area = 4
    End Function
    Implements IShape
End Class
Debug.Print "never printed"
