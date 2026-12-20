Class Scores
    Private data(1 To 3) As Long
    Public Sub Store(ByVal i As Long, ByVal v As Long)
        data(i) = v
    End Sub
    Public Function Total() As Long
        Dim i As Long
        For i = LBound(data) To UBound(data)
            Total = Total + data(i)
        Next
    End Function
End Class
Dim s As Scores
Set s = New Scores
Debug.Print s.Total()
s.Store 1, 10
s.Store 3, 5
Debug.Print s.Total()
Dim t As Scores
Set t = New Scores
t.Store 2, 100
Debug.Print t.Total() & " " & s.Total()
