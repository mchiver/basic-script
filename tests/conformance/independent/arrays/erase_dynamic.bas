Dim a() As Integer
ReDim a(3)
a(1) = 5
Debug.Print UBound(a)
Erase a
ReDim a(1)
Debug.Print UBound(a); a(1)
Erase a
Debug.Print UBound(a)
