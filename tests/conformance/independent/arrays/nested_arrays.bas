Dim v
v = Array(Array(1, 2), Array(3, 4, 5))
Debug.Print UBound(v); UBound(v(1))
Debug.Print v(0)(1); v(1)(0); v(1)(2)
Dim inner
inner = v(1)
inner(0) = 99
Debug.Print v(1)(0); inner(0)
