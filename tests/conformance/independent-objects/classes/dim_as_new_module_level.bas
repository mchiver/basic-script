Class Probe
    Public Id As Long
    Public Sub New()
        Debug.Print "probe created"
        Id = 7
    End Sub
End Class
Debug.Print "before"
Dim p As New Probe
Debug.Print "after"
Debug.Print p.Id
Debug.Print p Is Nothing
