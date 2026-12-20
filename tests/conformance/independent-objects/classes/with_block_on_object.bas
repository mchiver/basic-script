Class Card
    Public Suit As String
    Public Rank As Long
    Public Function Describe() As String
        Describe = Rank & " of " & Suit
    End Function
    Public Sub Promote()
        Rank = Rank + 1
    End Sub
End Class
Dim c As Card
Set c = New Card
With c
    .Suit = "hearts"
    .Rank = 9
    .Promote
    Debug.Print .Describe()
    Debug.Print .Rank * 2
End With
With New Card
    .Suit = "spades"
    Debug.Print .Describe()
End With
