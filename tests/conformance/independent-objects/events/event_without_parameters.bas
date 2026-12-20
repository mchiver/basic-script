Class Bell
    Public Event Ring()
    Event Quiet
    Public Sub Press()
        RaiseEvent Ring()
        RaiseEvent Ring
        RaiseEvent Quiet
        RaiseEvent Quiet()
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring()
    Debug.Print "ring"
End Sub
Sub b_Quiet()
    Debug.Print "quiet"
End Sub
Set b = New Bell
b.Press
