Dim g(1, 2), v
g(0, 0) = "a" : g(1, 2) = "z"
v = g
v(0, 0) = "changed"
Debug.Print g(0, 0); v(0, 0); v(1, 2)
Debug.Print LBound(v, 1); UBound(v, 1); LBound(v, 2); UBound(v, 2)
