Dim a(2)
a(0) = 1 : a(1) = 2 : a(2) = 3
Dim v
v = a
v(0) = 99
Debug.Print a(0); v(0)
a(1) = 50
Debug.Print a(1); v(1)
Debug.Print LBound(v); UBound(v)
Dim w
w = v
w(2) = "w"
Debug.Print v(2); w(2)
