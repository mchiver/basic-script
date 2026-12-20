Dim a(5), b(1 To 3), c(-2 To 2) As Integer, grid(2, 3), cube(1 To 2, 1 To 2, 1 To 2) As String
Const Size = 4
Dim sized(Size * 2), named(Size To Size + 1)
Debug.Print LBound(a); UBound(a); LBound(b); UBound(b); LBound(c); UBound(c)
Debug.Print UBound(grid, 1); UBound(grid, 2); LBound(grid, 2); UBound(cube, 3)
Debug.Print UBound(sized); LBound(named); UBound(named)
Debug.Print IsEmpty(a(0)); c(-2); "["; cube(1, 1, 1); "]"
c(-2) = 7.5: c(2) = -0.5
Debug.Print c(-2); c(2)
grid(2, 3) = "corner": grid(0, 0) = "origin"
Debug.Print grid(2, 3); grid(0, 0); IsEmpty(grid(1, 1))
cube(2, 1, 2) = "x"
Debug.Print cube(2, 1, 2) & cube(1, 2, 1) & "|"
Dim i, n
For i = LBound(c) To UBound(c): n = n + 1: Next
Debug.Print n
a(2.4) = "index rounds": Debug.Print a(2)
a(2.5) = "half to even": Debug.Print a(2)
a(3.5) = "up to four": Debug.Print a(4)
a("1") = "numeric string": Debug.Print a(1)
