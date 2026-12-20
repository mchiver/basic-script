Class Grade
    Private mScore As Long
    Public Property Get Letter() As String
        If mScore >= 50 Then
            Letter = "pass"
            Exit Property
        End If
        Letter = "fail"
    End Property
    Public Property Let Score(ByVal v As Long)
        If v > 100 Then Exit Property
        mScore = v
    End Property
    Public Property Get Score() As Long
        Score = mScore
    End Property
End Class
Dim g As Grade
Set g = New Grade
Debug.Print g.Letter
g.Score = 70
Debug.Print g.Letter
g.Score = 500
Debug.Print g.Score
