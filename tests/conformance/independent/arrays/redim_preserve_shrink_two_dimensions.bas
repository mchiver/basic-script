Dim g()
ReDim g(1 To 2, 1 To 3)
g(1, 1) = "a" : g(2, 2) = "b" : g(2, 3) = "c"
ReDim Preserve g(1 To 2, 1 To 2)
Debug.Print g(1, 1); g(2, 2); UBound(g, 2)
ReDim Preserve g(1 To 2, 1 To 4)
Debug.Print g(2, 2); IsEmpty(g(2, 3)); UBound(g, 2)
