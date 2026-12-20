Dim c As New Collection, i As Long, s As String
c.Add "b"
c.Add "d"
c.Add "a", , 1
c.Add "c", , 3
For i = 1 To c.Count
    s = s & c(i)
Next
Debug.Print s
