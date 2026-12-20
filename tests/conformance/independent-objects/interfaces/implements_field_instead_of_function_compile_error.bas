Interface IShape
    Function Area() As Double
End Interface
Class Square
    Implements IShape
    Public Area As Double
End Class
Debug.Print "never printed"
