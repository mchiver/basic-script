Dim a(5)
Dim n(3) As Integer
Dim s(2) As String
Debug.Print LBound(a); UBound(a)
Debug.Print IsEmpty(a(0)); n(3); "[" & s(2) & "]"
a(0) = "first"
a(5) = "last"
Debug.Print a(0); a(5)
n(1) = 2.5
Debug.Print n(1)
Debug.Print IsArray(a); IsArray(n)
