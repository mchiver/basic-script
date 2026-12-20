Option Explicit
Option Base 1
Sub Multiply(a(), b(), result())
  Dim i As Long, j As Long, k As Long, sum
  ReDim result(UBound(a, 1), UBound(b, 2))
  For i = 1 To UBound(a, 1)
    For j = 1 To UBound(b, 2)
      sum = 0
      For k = 1 To UBound(a, 2)
        sum = sum + a(i, k) * b(k, j)
      Next k
      result(i, j) = sum
    Next j
  Next i
End Sub
Sub Show(m())
  Dim i As Long, j As Long, line As String
  For i = 1 To UBound(m, 1)
    line = ""
    For j = 1 To UBound(m, 2)
      line = line & Right(Space(5) & m(i, j), 5)
    Next j
    Debug.Print line
  Next i
End Sub
Dim a(2, 3), b(3, 2), c(), i As Long, j As Long, n As Long
For i = 1 To 2
  For j = 1 To 3
    n = n + 1
    a(i, j) = n
    b(j, i) = n * 10
  Next
Next
Multiply a, b, c
Show a
Show c
Debug.Print UBound(c, 1); UBound(c, 2)
Dim identity(3, 3), product()
For i = 1 To 3: identity(i, i) = 1: Next
Multiply a, identity, product
Show product
For i = 1 To 9
  Debug.Print Right("  " & i * 7, 3);
Next
Debug.Print
