Function Deep(ByVal n As Long) As Long
    Deep = Deep(n + 1) + 1
End Function
Sub Try1()
    On Error GoTo H
    Debug.Print Deep(1)
    Debug.Print "not reached"
    Exit Sub
H:
    Debug.Print "caught " & Err.Number
End Sub
Try1
Debug.Print "still running"
On Error Resume Next
Dim r As Long
r = Deep(1)
Debug.Print r & " " & Err.Number
