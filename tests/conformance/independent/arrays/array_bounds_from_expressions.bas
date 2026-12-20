Const N = 2
Dim a(N + 1), b(N To N * 3)
Debug.Print UBound(a); LBound(b); UBound(b)
Dim d()
Dim lo, hi
lo = 5 : hi = 8
ReDim d(lo To hi)
Debug.Print LBound(d); UBound(d)
ReDim d(lo - 5 To hi \ 2, 1 To 2)
Debug.Print LBound(d, 1); UBound(d, 1); LBound(d, 2); UBound(d, 2)
ReDim d(0)
Debug.Print LBound(d); UBound(d)
