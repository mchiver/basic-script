Class Wheel
End Class
Class Door
End Class
Class Car
    Public Spare As Wheel
End Class
Dim c As Car, o As Object
Set c = New Car
Set c.Spare = New Wheel
Debug.Print TypeName(c.Spare)
Set o = New Door
Set c.Spare = o
Debug.Print "not reached"
