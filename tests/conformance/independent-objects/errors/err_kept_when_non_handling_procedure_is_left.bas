Sub QuietEnd()
    On Error Resume Next
    Err.Raise 9
End Sub
Sub QuietExit()
    On Error Resume Next
    Err.Raise 13
    Exit Sub
End Sub
Function QuietFunction() As Long
    On Error Resume Next
    QuietFunction = 1
    Err.Raise 6
    QuietFunction = 2
End Function
QuietEnd
Debug.Print Err.Number
Err.Clear
QuietExit
Debug.Print Err.Number
Err.Clear
Debug.Print QuietFunction()
Debug.Print Err.Number
