Class Counter
    Private n As Long
    Public Sub Increment()
        n = n + 1
    End Sub
    Public Function Current() As Long
        Current = n
    End Function
End Class
Class DoubleCounter
    Inherits Counter
    Public Sub Twice()
        Increment
        Me.Increment
    End Sub
End Class
Dim c As DoubleCounter
Set c = New DoubleCounter
c.Twice
c.Increment
Debug.Print c.Current()
