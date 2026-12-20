Dim a(1 To 2, 1 To 3), b(1 To 3, 1 To 2), c(1 To 2, 1 To 2)
Dim i, j, k, n
n = 0
For i = 1 To 2
  For j = 1 To 3
    n = n + 1
    a(i, j) = n
    b(j, i) = n * 2
  Next
Next
For i = 1 To 2
  For j = 1 To 2
    For k = 1 To 3
      c(i, j) = c(i, j) + a(i, k) * b(k, j)
    Next
  Next
Next
Debug.Print c(1, 1); c(1, 2)
Debug.Print c(2, 1); c(2, 2)
