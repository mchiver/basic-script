Sub Helper()
    On Error Resume Next
    Debug.Print "helper runs"
End Sub
On Error Resume Next
Err.Raise 9
Debug.Print Err.Number
Helper
Debug.Print Err.Number
