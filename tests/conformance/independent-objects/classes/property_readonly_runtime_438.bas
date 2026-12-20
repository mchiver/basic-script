Class Meter
    Private mReading As Long
    Public Property Get Reading() As Long
        Reading = mReading + 1
    End Property
End Class
Dim m As Object
Set m = New Meter
Debug.Print m.Reading
m.Reading = 5
Debug.Print "not reached"
