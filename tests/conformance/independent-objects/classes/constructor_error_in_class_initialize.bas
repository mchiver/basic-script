Class Fragile
    Private Sub Class_Initialize()
        Debug.Print "initialising"
        Err.Raise 700, "Fragile", "cannot start"
    End Sub
    Public Sub New()
        Debug.Print "new must not run"
    End Sub
End Class
Dim f As Fragile
On Error Resume Next
Set f = New Fragile
Debug.Print (f Is Nothing) & " " & Err.Number & " " & Err.Description
