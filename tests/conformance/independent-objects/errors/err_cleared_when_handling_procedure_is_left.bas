Sub ByExit()
    On Error GoTo H
    Err.Raise 9
    Exit Sub
H:
    Debug.Print "ByExit handler " & Err.Number
    Exit Sub
End Sub
Sub ByEnd()
    On Error GoTo H
    Err.Raise 9
    Exit Sub
H:
    Debug.Print "ByEnd handler " & Err.Number
End Sub
Function ByExitFunction() As Long
    On Error GoTo H
    Err.Raise 9
    Exit Function
H:
    ByExitFunction = Err.Number
    Exit Function
End Function
ByExit
Debug.Print Err.Number
ByEnd
Debug.Print Err.Number
Debug.Print ByExitFunction()
Debug.Print Err.Number
