On Error GoTo H
Dim z As Long
Debug.Print "a"
z = 1 \ z
Debug.Print "b"
Fails
Debug.Print "c"
GoTo Finish
H:
Debug.Print "handler " & Err.Number
Resume Next
Finish:
Debug.Print "end"
Sub Fails()
    Err.Raise 77
End Sub
