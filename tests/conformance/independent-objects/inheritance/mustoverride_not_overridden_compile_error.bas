MustInherit Class Shape
    Public MustOverride Function Area() As Double
    Public MustOverride Sub Draw()
End Class
Class Square
    Inherits Shape
    Public Overrides Function Area() As Double
        Area = 4
    End Function
End Class
Debug.Print "never printed"
