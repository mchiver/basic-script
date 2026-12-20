Dim a(1 To 5)
Dim b(-2 To 2) As Integer
Dim i
For i = 1 To 5
  a(i) = i * i
Next
Debug.Print LBound(a); UBound(a); a(1); a(5)
b(-2) = 7
b(2) = 9
Debug.Print LBound(b); UBound(b); b(-2); b(0); b(2)
Debug.Print UBound(b) - LBound(b) + 1
