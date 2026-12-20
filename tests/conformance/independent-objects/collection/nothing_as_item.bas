Dim c As New Collection
c.Add Nothing
c.Add "text"
c.Add Nothing, "none"
Debug.Print c.Count
Debug.Print c(1) Is Nothing
Debug.Print c("none") Is Nothing
Debug.Print IsObject(c(1)) & " " & IsObject(c(2))
