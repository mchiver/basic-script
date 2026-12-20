Sub Spin()
    Dim n As Long
    On Error Resume Next
    Do
        n = n + 1
        If n > 1000 Then n = 0
    Loop
End Sub
Sub Guarded()
    On Error GoTo H
    Spin
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "the step limit must not be caught"
End Sub
On Error Resume Next
Debug.Print "start"
Guarded
Debug.Print "not reached"
