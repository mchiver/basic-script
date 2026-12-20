Sub Work()
    On Error GoTo H
    Err.Raise 5
    Debug.Print "after resume next: " & Err.Number
    Err.Raise 6
Landing:
    Debug.Print "after resume label: " & Err.Number
    Exit Sub
H:
    Debug.Print "in handler: " & Err.Number
    If Err.Number = 5 Then Resume Next
    Resume Landing
End Sub
Work
