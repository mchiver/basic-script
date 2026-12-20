Class Mixed
    Public A As Long, B As String, C
    Private x, y As Long
    Public Sub Fill()
        x = "text"
        y = 2.6
        C = x & y
    End Sub
End Class
Dim m As New Mixed
m.A = 1.4
m.B = 5
m.Fill
Debug.Print m.A & " [" & m.B & "] " & m.C
Debug.Print TypeName(m.B) & " " & TypeName(m.C)
