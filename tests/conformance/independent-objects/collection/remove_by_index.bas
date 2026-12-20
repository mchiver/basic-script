Dim c As New Collection, i As Long
c.Add "a"
c.Add "b"
c.Add "c"
c.Add "d"
c.Remove 2
Debug.Print c.Count
For i = 1 To c.Count
    Debug.Print i & "=" & c(i)
Next
c.Remove 1
c.Remove c.Count
Debug.Print c.Count & " " & c(1)
