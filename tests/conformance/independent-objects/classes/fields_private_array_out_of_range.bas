Class Scores
    Private data(1 To 3) As Long
    Public Sub Store(ByVal i As Long, ByVal v As Long)
        data(i) = v
    End Sub
End Class
Dim s As Scores
Set s = New Scores
s.Store 3, 1
Debug.Print "stored"
s.Store 4, 1
Debug.Print "not reached"
