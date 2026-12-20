MustInherit Class Shape
    Public MustOverride Function Area() As Double
    Public MustOverride Function Label() As String
End Class
MustInherit Class Polygon
    Inherits Shape
    Public Overrides Function Label() As String
        Label = "polygon"
    End Function
End Class
Class Square
    Inherits Polygon
    Public Overrides Function Area() As Double
        Area = 16
    End Function
End Class
Dim s As Shape
Set s = New Square
Debug.Print s.Label() & " " & s.Area()
