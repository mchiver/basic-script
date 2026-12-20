Class Worker
    Private Sub Helper()
        Debug.Print "helper"
    End Sub
    Public Sub Run1()
        Helper
    End Sub
End Class
Dim w As Worker
Set w = New Worker
Debug.Print "never printed"
w.Helper
