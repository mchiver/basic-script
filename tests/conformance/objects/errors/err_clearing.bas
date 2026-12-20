Sub Tolerant()
    On Error Resume Next
    Debug.Print 1 \ 0
End Sub
Sub Handles1()
    On Error GoTo H
    Debug.Print 1 \ 0
    Exit Sub
H:
    Debug.Print "handling " & Err.Number
End Sub
Sub Helper()
    Debug.Print "helper sees " & Err.Number
End Sub
Sub Main()
    On Error GoTo H
    Tolerant
    Debug.Print "after a procedure that used Resume Next: " & Err.Number
    Handles1
    Debug.Print "after a procedure that handled: " & Err.Number
    Error 76
    Debug.Print "after Resume Next: " & Err.Number
    Exit Sub
H:
    Helper
    Debug.Print "after the helper: " & Err.Number
    Resume Next
End Sub
Main
