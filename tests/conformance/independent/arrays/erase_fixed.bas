Dim a(3) As Integer
Dim s(1) As String
a(1) = 5 : s(0) = "x"
Erase a
Erase s
Debug.Print a(1); UBound(a); "[" & s(0) & "]"
