Sub Work()
    On Error GoTo H
    Debug.Print "x"
    Exit Sub
H:
    Resume Nowhere
End Sub
Debug.Print "never printed"
