Dim a(2) As Integer, b(2) As String, c()
a(0) = 1 : b(0) = "x"
ReDim c(4)
Erase a, b, c
Debug.Print a(0); "[" & b(0) & "]"
ReDim c(1)
Debug.Print UBound(c)
