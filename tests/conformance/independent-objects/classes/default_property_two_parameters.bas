Class Board
    Private cells(2, 2) As Long
    Public Default Property Get At(ByVal r As Long, ByVal c As Long) As Long
        At = cells(r, c)
    End Property
    Public Property Let At(ByVal r As Long, ByVal c As Long, ByVal v As Long)
        cells(r, c) = v
    End Property
End Class
Dim b As Board
Set b = New Board
b(1, 2) = 12
b(0, 0) = b(1, 2) + 1
Debug.Print b(1, 2) & " " & b(0, 0) & " " & b(2, 2)
Debug.Print b.At(1, 2)
