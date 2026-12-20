Interface IShape
    Function Area() As Double
End Interface
Class Square
    Implements IShape
    Private Function Area() As Double
        Area = 4
    End Function
End Class
Debug.Print "never printed"
