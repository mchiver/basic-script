Class Slot
    Private mV
    Public Property Get Content()
        Content = mV
    End Property
    Public Property Let Content(ByVal x)
        mV = x
    End Property
End Class
Dim s As Object, other As Object
Set s = New Slot
Set other = New Slot
s.Content = 4
Debug.Print s.Content
Set s.Content = other
Debug.Print "not reached"
