Class Bell
    Public Event Ring()
End Class
Sub OnRing()
End Sub
Dim b As New Bell
Debug.Print "never printed"
AddHandler b.Ring, AddressOf OnRing
