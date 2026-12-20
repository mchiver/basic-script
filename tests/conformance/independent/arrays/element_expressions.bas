Dim a(5), i
For i = 0 To 5
  a(i) = i
Next
i = 2
Debug.Print a(i + 1); a(a(2)); a(i * 2) + a(1)
a(a(1)) = "set"
Debug.Print a(1)
a(i) = a(i) + 100
Debug.Print a(2)
