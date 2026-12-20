Dim c As New Collection, k As String
c.Add "first"
c.Add "keyed", "1"
Debug.Print c(1) & " " & c("1")
k = "1"
Debug.Print c(k)
c.Remove "1"
Debug.Print c.Count & " " & c(1)
