Dim a(1 To 3), item, total
a(1) = 10 : a(2) = 20 : a(3) = 30
For Each item In a
  Debug.Print item
  total = total + item
Next
Debug.Print total
For Each item In Array("x", "y", "z")
  Debug.Print item;
Next item
Debug.Print
