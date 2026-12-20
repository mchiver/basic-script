Class Bell
    Public Event Ring(ByVal times As Long)
    Public Sub Press()
        RaiseEvent Ring(2)
    End Sub
End Class
Class Horn
    Public Event Ring(ByVal times As Long)
    Public Sub Press()
        RaiseEvent Ring(5)
    End Sub
End Class
Dim WithEvents b As Object
Sub b_Ring(ByVal times As Long)
    Debug.Print TypeName(b) & " rang " & times
End Sub
Set b = New Bell
b.Press
Set b = New Horn
b.Press
