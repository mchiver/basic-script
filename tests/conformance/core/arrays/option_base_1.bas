Option Base 1
Dim a(3), grid(2, 2), b(0 To 1), v, d()
Debug.Print LBound(a); UBound(a); LBound(grid, 1); LBound(grid, 2); LBound(b)
v = Array("first", "second")
Debug.Print LBound(v); UBound(v); v(1)
ReDim d(4)
Debug.Print LBound(d); UBound(d)
v = Split("a b c")
Debug.Print LBound(v); UBound(v), "Split stays 0-based"
Sub Show(ParamArray items())
  Debug.Print LBound(items); UBound(items), "so does a ParamArray"
End Sub
Show 1, 2, 3
a(0) = "below the lower bound"
