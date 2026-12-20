Class Counter
    Public Value As Long
    Public Label As String
End Class
Dim a As Counter, b As Counter
Set a = New Counter
Set b = New Counter
a.Value = 5
a.Label = "first"
b.Value = a.Value + 1
Debug.Print a.Value & " " & a.Label
Debug.Print b.Value & " [" & b.Label & "]"
a.Value = a.Value * 2
Debug.Print a.Value & " " & b.Value
