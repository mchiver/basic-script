Class Point
    Public X As Long
    Public Y As Long
    Public Sub New(ByVal px As Long, ByVal py As Long)
        X = px
        Y = py
    End Sub
End Class
Dim p As Point
Set p = New Point(3, 4)
Debug.Print p.X & "," & p.Y
Dim q
Set q = New Point(p.Y, p.X)
Debug.Print q.X & "," & q.Y
