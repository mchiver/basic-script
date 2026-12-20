Sub Work()
    Dim z As Long
    On Error GoTo H
    z = 5
    z = z \ 0
    Err.Raise 77
    Exit Sub
H:
    Debug.Print Err.Number & " at line " & Err.Line
    Resume Next
End Sub
Work
On Error Resume Next
Dim q As Long
q = CLng("x")
Debug.Print Err.Number & " at line " & Err.Line
