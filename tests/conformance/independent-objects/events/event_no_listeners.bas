Class Bell
    Public Event Ring(ByVal times As Long)
    Public Sub Press()
        Debug.Print "pressing"
        RaiseEvent Ring(2)
        Debug.Print "pressed"
    End Sub
End Class
Dim b As Bell
Set b = New Bell
b.Press
Dim WithEvents w As Bell
Set w = New Bell
w.Press
