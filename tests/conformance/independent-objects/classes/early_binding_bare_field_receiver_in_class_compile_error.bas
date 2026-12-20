Class Wheel
    Public Size As Long
End Class
Class Car
    Private spare As Wheel
    Public Function Check() As Long
        Check = spare.Pressure
    End Function
End Class
Debug.Print "never printed"
