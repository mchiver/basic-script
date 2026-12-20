Sub Callee()
    On Error GoTo 0
    Dim z As Long
    z = 1 \ z
    Debug.Print "not reached"
End Sub
Sub Quiet()
    On Error Resume Next
    Err.Raise 5
End Sub
Sub Caller()
    On Error GoTo H
    Quiet
    Debug.Print "after quiet"
    Callee
    Debug.Print "resumed after callee"
    Exit Sub
H:
    Debug.Print "caller handled " & Err.Number
    Resume Next
End Sub
Caller
