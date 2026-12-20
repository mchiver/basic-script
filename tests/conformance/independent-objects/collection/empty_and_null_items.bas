Dim c As New Collection, e
c.Add e
c.Add Null
c.Add ""
Debug.Print c.Count
Debug.Print IsEmpty(c(1)) & " " & IsNull(c(2)) & " " & Len(c(3))
