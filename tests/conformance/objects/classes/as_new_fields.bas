Class Team
    Public Name As String
    Private members As New Collection
    Public Scores As New Dictionary
    Public Sub Join1(ByVal who As String)
        members.Add who
        Scores(who) = 0
    End Sub
    Public Function Roster() As String
        Dim m
        For Each m In members
            Roster = Roster & m & "=" & Scores(m) & " "
        Next
    End Function
End Class

Dim red As New Team, blue As New Team
red.Join1 "ann" : red.Join1 "bob" : blue.Join1 "cy"
red.Scores("bob") = 3
Debug.Print red.Roster(); "/ "; blue.Roster()
Debug.Print red.Scores Is blue.Scores; red.Scores.Count; blue.Scores.Count
