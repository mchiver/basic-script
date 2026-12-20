Class Bell
    Public Event Ring(ByVal times As Long)
    Public Sub Press()
        RaiseEvent Ring(1)
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring()
    Debug.Print "ring"
End Sub
Debug.Print "never printed"
Set b = New Bell
b.Press
