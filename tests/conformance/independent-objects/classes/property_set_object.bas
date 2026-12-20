Class Engine
    Public Power As Long
End Class
Class Car
    Private mEngine As Engine
    Public Property Get Motor() As Engine
        Set Motor = mEngine
    End Property
    Public Property Set Motor(ByVal value As Engine)
        Debug.Print "setting"
        Set mEngine = value
    End Property
End Class
Dim c As Car, e As Engine
Set c = New Car
Debug.Print c.Motor Is Nothing
Set e = New Engine
e.Power = 90
Set c.Motor = e
Debug.Print c.Motor Is e
Debug.Print c.Motor.Power
c.Motor.Power = 120
Debug.Print e.Power
Set c.Motor = Nothing
Debug.Print c.Motor Is Nothing
