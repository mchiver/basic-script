Class Meter
    Private mReading As Long
    Public Property Get Reading() As Long
        Reading = mReading
    End Property
End Class
Dim m As Meter
Set m = New Meter
Debug.Print "never printed"
m.Reading = 5
