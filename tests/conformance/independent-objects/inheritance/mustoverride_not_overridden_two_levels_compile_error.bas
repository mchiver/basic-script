MustInherit Class Shape
    Public MustOverride Function Area() As Double
End Class
MustInherit Class Polygon
    Inherits Shape
    Public Sides As Long
End Class
Class Square
    Inherits Polygon
End Class
Debug.Print "never printed"
