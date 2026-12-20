Interface IShape
    Function Area() As Double
End Interface
Class Square
    Implements IShape
    Public Side As Double
    Public Function Area() As Double
        Area = Side * Side
    End Function
End Class

Dim s As IShape
Set s = New Square
s.Side = 2
