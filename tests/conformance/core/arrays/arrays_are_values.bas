Dim a(2), b, c(), d() As Long, i
a(0) = 1: a(1) = 2: a(2) = 3
b = a
b(0) = 100
Debug.Print a(0); b(0), "assigning to a Variant copies"
c = a
c(1) = 200
Debug.Print a(1); c(1), "assigning to a dynamic array copies"
ReDim d(1)
d(0) = 7
b = d
d(0) = 8
Debug.Print b(0); d(0); TypeName(b)
c = Array("x", "y", "z", "w")
Debug.Print UBound(c); c(3)
b = Array(Array(1, 2), Array(3, 4))
c = b
c(0)(0) = "deep"
Debug.Print b(0)(0); c(0)(0), "nested arrays are copied as well"
Function Build()
  Dim local(1)
  local(0) = "built": local(1) = "here"
  Build = local
End Function
b = Build()
Debug.Print b(0); b(1); UBound(Build())
Dim matrix(1, 1), copy
matrix(0, 0) = "a": matrix(1, 1) = "d"
copy = matrix
copy(1, 1) = "changed"
Debug.Print matrix(1, 1); copy(1, 1); UBound(copy, 2)
For Each i In a
  i = i * 10
Next
Debug.Print a(0); a(1); a(2), "the For Each variable is a copy"
Erase a
Debug.Print IsEmpty(a(0)); UBound(a), "Erase resets a fixed array"
