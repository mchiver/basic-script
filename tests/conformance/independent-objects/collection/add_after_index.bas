Dim c As New Collection, i As Long, s As String
c.Add "a"
c.Add "c"
c.Add "b", , , 1
c.Add "d", , , 3
c.Add "e", "ke", , c.Count
For i = 1 To c.Count
    s = s & c(i)
Next
Debug.Print s
Debug.Print c("ke")
