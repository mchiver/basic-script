Dim c As New Collection
c.Add "red", "r"
c.Add "green", "g"
c.Add "blue", "b"
Debug.Print c("g")
Debug.Print c.Item("b")
Debug.Print c(1) & " " & c("r")
Dim k As String
k = "g"
Debug.Print c(k)
Debug.Print c.Count
