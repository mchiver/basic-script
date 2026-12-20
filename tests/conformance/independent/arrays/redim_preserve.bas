Dim a() As Integer
ReDim a(2)
a(0) = 10 : a(1) = 20 : a(2) = 30
ReDim Preserve a(4)
Debug.Print UBound(a); ":"; a(0); ","; a(1); ","; a(2); ","; a(3); ","; a(4)
ReDim Preserve a(1)
Debug.Print UBound(a); ":"; a(0); ","; a(1)
ReDim a(1)
Debug.Print a(0); ","; a(1)
