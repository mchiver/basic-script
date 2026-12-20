Class Bell
    Public Event Ring()
    Public Sub Press()
        Debug.Print "before"
        RaiseEvent Ring
        Debug.Print "not reached"
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring()
    Dim z As Long
    Debug.Print "in handler"
    Debug.Print 1 \ z
    Debug.Print "not reached"
End Sub
Set b = New Bell
b.Press
Debug.Print "not reached"
