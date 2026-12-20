Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Rang()
    Debug.Print "rang called directly"
End Sub
Sub b_Ring()
    Debug.Print "ring"
End Sub
Set b = New Bell
b.Press
b_Rang
