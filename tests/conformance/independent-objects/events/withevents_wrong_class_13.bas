Class Bell
    Public Event Ring()
End Class
Class Horn
    Public Event Ring()
End Class
Dim WithEvents b As Bell
Sub b_Ring()
End Sub
Dim v
Set b = New Bell
Debug.Print "bell ok"
Set v = New Horn
Set b = v
Debug.Print "not reached"
