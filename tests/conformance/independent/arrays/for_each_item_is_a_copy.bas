Dim a(2), item
a(0) = 1 : a(1) = 2 : a(2) = 3
For Each item In a
  item = item * 10
Next
Debug.Print a(0); a(1); a(2)
