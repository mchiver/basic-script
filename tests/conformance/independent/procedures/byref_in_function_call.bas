Function Bump(x)
  x = x + 1
  Bump = x * 10
End Function
Dim a, r
a = 1
r = Bump(a)
Debug.Print r; a
r = Bump((a))
Debug.Print r; a
r = Bump(a + 0)
Debug.Print r; a
r = Bump(5)
Debug.Print r
