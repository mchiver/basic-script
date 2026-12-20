Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
    End Sub
End Class
Dim WithEvents b As Bell
Dim depth As Long
Sub b_Ring()
    depth = depth + 1
    b.Press
End Sub
Set b = New Bell
On Error Resume Next
b.Press
Debug.Print Err.Number & " " & (depth > 10)
Err.Clear
Set b = Nothing
Debug.Print "still running " & Err.Number
