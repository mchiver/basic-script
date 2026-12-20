Class Slot
    Private mV
    Public Property Let Content(ByVal x)
        mV = x
    End Property
End Class
Dim s As Slot
Set s = New Slot
Debug.Print "never printed"
Set s.Content = s
