Class Part
    Private Sub Class_Initialize()
        Debug.Print "part init"
        Err.Raise 700, "Part", "no parts"
    End Sub
End Class
Class Machine
    Public Gear As New Part
    Private Sub Class_Initialize()
        Debug.Print "machine init must not run"
    End Sub
    Public Sub New()
        Debug.Print "machine new must not run"
    End Sub
End Class
Dim m As Machine
On Error Resume Next
Set m = New Machine
Debug.Print Err.Number & " " & Err.Source & " " & (m Is Nothing)
