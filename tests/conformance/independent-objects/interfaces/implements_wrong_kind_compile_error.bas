Interface IShape
    Function Area() As Double
End Interface
Class Square
    Implements IShape
    Public Sub Area()
    End Sub
End Class
Debug.Print "never printed"
