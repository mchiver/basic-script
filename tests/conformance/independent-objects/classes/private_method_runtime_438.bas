Class Worker
    Private Sub Helper()
        Debug.Print "helper"
    End Sub
    Public Sub Run1()
        Helper
        Me.Helper
    End Sub
End Class
Dim w As Object
Set w = New Worker
w.Run1
w.Helper
Debug.Print "not reached"
