Class Slot
    Private mV As Object
    Public Property Get Content() As Object
        Set Content = mV
    End Property
    Public Property Set Content(ByVal x As Object)
        Set mV = x
    End Property
End Class
Dim s As Object
Set s = New Slot
Set s.Content = s
Debug.Print s.Content Is s
s.Content = 5
Debug.Print "not reached"
