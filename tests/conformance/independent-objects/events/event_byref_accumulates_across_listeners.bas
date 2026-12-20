Class Poll
    Public Event Vote(ByRef total As Long)
    Public Function Count1() As Long
        Dim total As Long
        RaiseEvent Vote(total)
        Count1 = total
    End Function
End Class
Dim WithEvents a As Poll
Dim WithEvents b As Poll
Sub a_Vote(ByRef total As Long)
    total = total + 1
End Sub
Sub b_Vote(ByRef total As Long)
    total = total * 10 + 5
End Sub
Dim p As Poll
Set p = New Poll
Set a = p
Set b = p
Debug.Print p.Count1()
Set a = Nothing
Debug.Print p.Count1()
