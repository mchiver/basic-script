Class Cell
    Public N As Integer
    Public Sub New(ByVal n As Integer)
        Me.N = n
    End Sub
End Class
Dim c As Cell
Set c = New Cell("12")
Debug.Print c.N + 1
Set c = New Cell(2.5)
Debug.Print c.N
Set c = New Cell("abc")
Debug.Print "not reached"
