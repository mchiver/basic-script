Class Engine
    Public Power As Long
End Class
Class Car
    Private mEngine As New Engine
    Public Property Get Motor() As Engine
        Set Motor = mEngine
    End Property
End Class
Dim c As New Car
Debug.Print "never printed"
Debug.Print c.Motor.Torque
