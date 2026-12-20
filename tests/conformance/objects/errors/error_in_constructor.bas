Class Percent
    Public Value As Long
    Public Sub New(ByVal v As Long)
        If v < 0 Or v > 100 Then Err.Raise vbObjectError + 1, "Percent", v & " is not a percentage"
        Value = v
    End Sub
End Class

Function Make(ByVal v) As Percent
    On Error GoTo Bad
    Set Make = New Percent(v)
    Exit Function
Bad:
    Debug.Print Err.Source & ": " & Err.Description
    Set Make = New Percent(0)
End Function

Debug.Print Make(50).Value
Debug.Print Make(150).Value
Dim p As Percent
On Error Resume Next
Set p = New Percent(-1)
Debug.Print p Is Nothing; Err.Number - vbObjectError
