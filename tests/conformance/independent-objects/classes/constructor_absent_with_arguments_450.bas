Class Plain
    Public Tag As String
End Class
Dim p As Object
Set p = New Plain
Debug.Print "made one"
Set p = New Plain("x")
Debug.Print "not reached"
