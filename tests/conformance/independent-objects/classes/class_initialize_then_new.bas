Class Widget
    Public Size As Long
    Public Label As String
    Private Sub Class_Initialize()
        Debug.Print "init sees " & Size & " [" & Label & "]"
        Size = 5
        Label = "fresh"
    End Sub
    Public Sub New(ByVal extra As Long)
        Debug.Print "new sees " & Size & " [" & Label & "]"
        Size = Size + extra
    End Sub
End Class
Dim w As Widget
Debug.Print "before"
Set w = New Widget(2)
Debug.Print "after " & w.Size
