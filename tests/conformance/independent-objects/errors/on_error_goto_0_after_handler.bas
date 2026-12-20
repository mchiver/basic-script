Sub Work()
    Dim z As Long
    On Error GoTo H
    On Error GoTo 0
    Debug.Print "unguarded"
    z = 1 \ z
    Exit Sub
H:
    Debug.Print "must not run"
End Sub
Work
