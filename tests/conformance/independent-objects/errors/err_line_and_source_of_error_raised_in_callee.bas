Sub Inner()
    Debug.Print "inner"
    Err.Raise 321, "InnerSource", "from inner"
End Sub
Sub Middle()
    Inner
End Sub
Sub Outer()
    On Error GoTo H
    Middle
    Exit Sub
H:
    Debug.Print Err.Number & " " & Err.Source & " " & Err.Description & " line " & Err.Line
End Sub
Outer
Function Half(ByVal n As Long) As Long
    Half = 10 \ n
End Function
On Error Resume Next
Dim r As Long
r = Half(0)
Debug.Print Err.Number & " line " & Err.Line
