Dim a(2) As Integer
Dim b() As Integer
a(0) = 1 : a(1) = 2 : a(2) = 3
b = a
b(0) = 99
Debug.Print a(0); b(0); UBound(b)
a(2) = 7
Debug.Print a(2); b(2)
