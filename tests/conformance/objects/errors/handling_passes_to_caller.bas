Sub Worker()
    On Error GoTo Trap
    Error 5
    Exit Sub
Trap:
    Debug.Print "Worker handles " & Err.Number
    On Error Resume Next
    Error 6
    Debug.Print "not reached"
End Sub

Sub Main()
    On Error GoTo Trap
    Worker
    Debug.Print "Main continues"
    Exit Sub
Trap:
    Debug.Print "Main handles " & Err.Number & " from line " & Err.Line
    Resume Next
End Sub
Main
