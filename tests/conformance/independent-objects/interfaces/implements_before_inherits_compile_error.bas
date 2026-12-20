Interface IShape
    Function Area() As Double
End Interface
Class Figure
    Public Function Area() As Double
        Area = 4
    End Function
End Class
Class Square
    Implements IShape
    Inherits Figure
End Class
Debug.Print "never printed"
