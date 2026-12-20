Sub Inner()
    Err.Raise 5
    Debug.Print "inner not reached"
End Sub
Sub Middle()
    On Error GoTo H
    Inner
    Debug.Print "middle not reached"
    Exit Sub
H:
    Debug.Print "middle caught " & Err.Number
End Sub
Sub Outer()
    On Error GoTo H
    Middle
    Debug.Print "outer continues, err " & Err.Number
    Exit Sub
H:
    Debug.Print "outer must not catch"
End Sub
Outer
