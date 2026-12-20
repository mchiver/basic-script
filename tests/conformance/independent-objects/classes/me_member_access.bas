Class Tally
    Public Hits As Long
    Public Sub Hit()
        Me.Hits = Me.Hits + 1
        Hits = Hits + 10
    End Sub
    Public Function Report() As String
        Report = TypeName(Me) & ":" & Me.Hits
    End Function
End Class
Dim t As Tally
Set t = New Tally
t.Hit
t.Hit
Debug.Print t.Report()
