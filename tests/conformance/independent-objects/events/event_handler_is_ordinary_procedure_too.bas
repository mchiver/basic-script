Class Bell
    Public Event Ring(ByVal n As Long)
    Public Sub Press()
        RaiseEvent Ring(1)
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring(ByVal n As Long)
    Debug.Print "ring " & n
End Sub
b_Ring 7
Set b = New Bell
b.Press
b_Ring 8
