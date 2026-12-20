Option Base 1
Dim a(3)
Dim b(0 To 2)
Debug.Print LBound(a); UBound(a)
Debug.Print LBound(b); UBound(b)
Dim v
v = Array("x", "y")
Debug.Print LBound(v); UBound(v); v(1); v(2)
Dim parts
parts = Split("p,q", ",")
Debug.Print LBound(parts); UBound(parts); parts(0)
Dim m(2, 3)
Debug.Print LBound(m, 1); LBound(m, 2); UBound(m, 1); UBound(m, 2)
