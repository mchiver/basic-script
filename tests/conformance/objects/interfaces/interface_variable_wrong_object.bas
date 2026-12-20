Interface IShape
    Function Area() As Double
End Interface
Class Square
    Implements IShape
    Public Function Area() As Double
        Area = 4
    End Function
End Class
Class Lookalike
    Public Function Area() As Double
        Area = 1
    End Function
End Class

Dim s As IShape
Set s = New Square
Debug.Print s.Area()
Set s = New Lookalike
