Class Marker
    Public Id As Long
End Class
Class Holder
    Private mV
    Public Property Get Content()
        If IsObject(mV) Then
            Set Content = mV
        Else
            Content = mV
        End If
    End Property
    Public Property Let Content(ByVal x)
        Debug.Print "Let runs"
        mV = x
    End Property
    Public Property Set Content(ByVal x)
        Debug.Print "Set runs"
        Set mV = x
    End Property
End Class
Dim h As Holder, m As Marker
Set h = New Holder
h.Content = "text"
Debug.Print h.Content
Set m = New Marker
m.Id = 9
Set h.Content = m
Debug.Print h.Content.Id
h.Content = 5
Debug.Print h.Content + 1
