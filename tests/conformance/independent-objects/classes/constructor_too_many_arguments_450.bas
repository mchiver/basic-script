Class Point
    Public X As Long
    Public Sub New(ByVal px As Long)
        X = px
    End Sub
End Class
Dim p As Object
Set p = New Point(1)
Debug.Print p.X
Set p = New Point(1, 2)
Debug.Print "not reached"
