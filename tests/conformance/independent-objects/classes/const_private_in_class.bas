Class Circle
    Const Pi = 3.5
    Private Const Scale1 As Long = 2
    Public Function Area(ByVal r As Double) As Double
        Area = Pi * r * r * Scale1
    End Function
End Class
Dim c As Circle
Set c = New Circle
Debug.Print c.Area(2)
