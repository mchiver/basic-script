Class Wheel
    Public Size As Long
End Class
Class Car
    Public Spare As Wheel
End Class
Dim c As New Car
Debug.Print "never printed"
Debug.Print c.Spare.Pressure
