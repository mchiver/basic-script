Sub Inner()
    On Error GoTo H
    Err.Raise 5, "Inner", "original"
    Exit Sub
H:
    Debug.Print "inner cleanup"
    Err.Raise Err.Number, Err.Source, Err.Description & " (rethrown)"
End Sub
Sub Outer()
    On Error GoTo H
    Inner
    Exit Sub
H:
    Debug.Print Err.Number & " " & Err.Source & " " & Err.Description & " line " & Err.Line
End Sub
Outer
Debug.Print "--"
Inner
Debug.Print "not reached"
