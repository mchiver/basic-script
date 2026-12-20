Class Bell
    Public Event Ring()
End Class
Sub Work()
    Dim WithEvents b As Bell
End Sub
Debug.Print "never printed"
