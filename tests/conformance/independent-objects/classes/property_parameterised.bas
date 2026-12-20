Class Sheet
    Private cells(1 To 3, 1 To 3) As String
    Public Property Get Cell(ByVal r As Long, ByVal c As Long) As String
        Cell = cells(r, c)
    End Property
    Public Property Let Cell(ByVal r As Long, ByVal c As Long, ByVal value As String)
        cells(r, c) = value
    End Property
End Class
Dim s As Sheet
Set s = New Sheet
s.Cell(1, 2) = "x"
s.Cell(3, 3) = "end"
Debug.Print "[" & s.Cell(1, 1) & "]"
Debug.Print s.Cell(1, 2)
Debug.Print s.Cell(3, 3)
s.Cell(1, 2) = s.Cell(1, 2) & s.Cell(3, 3)
Debug.Print s.Cell(1, 2)
