Dim g()
ReDim g(1, 1)
g(0, 0) = "a" : g(1, 1) = "d"
ReDim Preserve g(1, 3)
g(1, 3) = "z"
Debug.Print g(0, 0); g(1, 1); g(1, 3); UBound(g, 1); UBound(g, 2)
Debug.Print IsEmpty(g(0, 3))
