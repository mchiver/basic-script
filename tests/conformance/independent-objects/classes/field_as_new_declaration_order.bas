Class First1
    Private Sub Class_Initialize()
        Debug.Print "first made"
    End Sub
End Class
Class Second1
    Private Sub Class_Initialize()
        Debug.Print "second made"
    End Sub
End Class
Class Holder
    Public A As New First1
    Public N As Long
    Private B As New Second1
    Private Sub Class_Initialize()
        Debug.Print "holder init"
    End Sub
    Public Sub New()
        Debug.Print "holder new"
    End Sub
End Class
Dim h As New Holder
Dim h2 As New Holder
Debug.Print h.A Is h2.A
