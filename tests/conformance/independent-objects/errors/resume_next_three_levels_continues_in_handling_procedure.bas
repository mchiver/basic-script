Sub Deepest()
    Debug.Print "deepest fails"
    Err.Raise 9
End Sub
Sub Deeper()
    Deepest
    Debug.Print "deeper must not continue"
End Sub
Sub Middle()
    On Error Resume Next
    Deeper
    Debug.Print "middle continues, err " & Err.Number
End Sub
Sub Top()
    On Error GoTo H
    Middle
    Debug.Print "top continues, err " & Err.Number
    Exit Sub
H:
    Debug.Print "top must not handle"
End Sub
Top
