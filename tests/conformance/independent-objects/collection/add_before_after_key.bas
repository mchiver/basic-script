Dim c As New Collection, x, s As String
c.Add "m", "km"
c.Add "first", "kf", "km"
c.Add "last", "kl", , "km"
c.Add "second", , , "kf"
c.Add "beforelast", "kb", "KL"
For Each x In c
    s = s & "/" & x
Next
Debug.Print s
Debug.Print c("kb") & " " & c(4)
