Dim a() As String
ReDim a(3)
Debug.Print LBound(a); UBound(a); "[" & a(0) & "]"
a(0) = "x"
a(3) = "y"
Debug.Print a(0); a(3)
ReDim a(5)
Debug.Print UBound(a); "[" & a(0) & "]"
Dim n
n = 2
ReDim a(n * 2)
Debug.Print UBound(a)
ReDim a(1 To 3)
Debug.Print LBound(a); UBound(a)
