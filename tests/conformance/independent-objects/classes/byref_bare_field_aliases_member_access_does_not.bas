Class Counter
    Private n As Long
    Public Total As Long
    Public Sub Run1()
        Bump n
        Bump n
        Bump Total
        Bump Me.Total
        Debug.Print n & " " & Total
    End Sub
End Class
Sub Bump(ByRef x As Long)
    x = x + 1
End Sub
Dim c As New Counter
c.Run1
Bump c.Total
Debug.Print c.Total
