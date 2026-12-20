MustInherit Class Shape
    Public MustOverride Function Area() As Double
        Area = 0
    End Function
End Class
Debug.Print "never printed"
