Class Grid
    Public Marks(2) As Long
End Class
Dim g As Grid
Set g = New Grid
g.Marks(1) = 7
g.Marks(2) = g.Marks(1) + 1
Debug.Print g.Marks(0) & " " & g.Marks(1) & " " & g.Marks(2)
Debug.Print UBound(g.Marks)
