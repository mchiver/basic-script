Class Pricer
    Public Overridable Function Price(ByVal qty As Long, Optional ByVal unit As Double = 2) As Double
        Price = qty * unit
    End Function
End Class
Class Discount
    Inherits Pricer
    Public Overrides Function Price(ByVal qty As Long, Optional ByVal unit As Double = 2) As Double
        Price = MyBase.Price(qty, unit) * 0.5
    End Function
End Class
Dim p As Pricer
Set p = New Pricer
Debug.Print p.Price(3)
Debug.Print p.Price(3, 10)
Set p = New Discount
Debug.Print p.Price(3)
Debug.Print p.Price(3, 10)
