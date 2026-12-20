Class Sensor
    Public Property Get Reading() As Long
        Err.Raise 700, "Sensor", "offline"
    End Property
End Class
Function Check(ByVal n As Long) As Boolean
    Check = (10 \ n) > 1
End Function
Dim s As New Sensor
On Error Resume Next
If Check(0) Then
    Debug.Print "then runs, err " & Err.Number & " line " & Err.Line
Else
    Debug.Print "else must not run"
End If
Err.Clear
If s.Reading > 5 Then Debug.Print "then runs, " & Err.Description Else Debug.Print "else must not run"
Do While s.Reading > 5
    Debug.Print "body runs once"
    Exit Do
Loop
