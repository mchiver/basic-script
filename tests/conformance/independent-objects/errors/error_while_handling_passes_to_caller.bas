Sub Work()
    Dim z As Long, a(2) As Long
    On Error GoTo H
    z = 1 \ z
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "handling " & Err.Number
    a(5) = 1
    Debug.Print "not reached either"
End Sub
Sub Caller()
    On Error GoTo H2
    Work
    Debug.Print "not reached"
    Exit Sub
H2:
    Debug.Print "caller got " & Err.Number
End Sub
Caller
Debug.Print "end " & Err.Number
