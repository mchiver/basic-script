Class Grid
    Private cells(1 To 3, 1 To 3) As String
    Public Property Get Cell(ByVal row As Long, ByVal col As Long) As String
        Cell = cells(row, col)
    End Property
    Public Property Let Cell(ByVal row As Long, ByVal col As Long, ByVal value As String)
        cells(row, col) = value
    End Property
    Public Function Row(ByVal r As Long) As String
        Dim c As Long
        For c = 1 To 3
            Row = Row & "[" & Cell(r, c) & "]"
        Next
    End Function
End Class

Dim g As New Grid, r As Long
g.Cell(1, 1) = "x"
g.Cell(2, 2) = "o"
g.Cell(3, 3) = g.Cell(1, 1) & g.Cell(2, 2)
For r = 1 To 3
    Debug.Print g.Row(r)
Next
