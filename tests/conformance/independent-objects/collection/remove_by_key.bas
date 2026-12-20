Dim c As New Collection
c.Add "a", "ka"
c.Add "b", "kb"
c.Add "c", "kc"
c.Remove "kb"
Debug.Print c.Count & " " & c(1) & c(2)
Debug.Print c("kc")
c.Add "again", "kb"
Debug.Print c("kb") & " at " & c.Count & ": " & c(3)
