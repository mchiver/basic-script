Class Team
    Private members As New Collection
    Public Sub Join1(ByVal who As String)
        members.Add who
    End Sub
    Public Function Size() As Long
        Size = members.Count
    End Function
End Class
Dim a As New Team, b As New Team
a.Join1 "x"
a.Join1 "y"
b.Join1 "z"
Debug.Print a.Size() & " " & b.Size()
