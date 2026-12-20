Class Bell
    Public Event Ring()
End Class
Dim WithEvents b As Bell
Debug.Print "never printed"
Sub OnRing() Handles b.Ring
End Sub
