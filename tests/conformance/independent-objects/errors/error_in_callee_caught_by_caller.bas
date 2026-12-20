Sub Inner()
    Dim z As Long
    Debug.Print "inner start"
    z = 1 \ z
    Debug.Print "inner not reached"
End Sub
Sub Middle()
    Debug.Print "middle start"
    Inner
    Debug.Print "middle not reached"
End Sub
Sub Outer()
    On Error GoTo Caught
    Debug.Print "outer start"
    Middle
    Debug.Print "outer continues"
    Exit Sub
Caught:
    Debug.Print "outer caught " & Err.Number
    Resume Next
End Sub
Outer
Debug.Print "end"
