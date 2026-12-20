Class Bell
    Public Event Ring(ByVal times As Long)
    Public Sub Press()
        Debug.Print "pressing"
        RaiseEvent Ring(1)
        Debug.Print "not reached"
    End Sub
End Class
Dim WithEvents b As Object
Sub b_Ring()
    Debug.Print "not reached"
End Sub
Set b = New Bell
Debug.Print "attached"
b.Press
