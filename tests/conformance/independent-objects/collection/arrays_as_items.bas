Dim c As New Collection, a(2) As Long
a(1) = 5
c.Add a
c.Add Array("x", "y")
a(1) = 99
Debug.Print c(1)(1) & " " & c(2)(0) & c(2)(1)
Debug.Print UBound(c(1)) & " " & IsArray(c(2))
