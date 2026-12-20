Sub Inc(x)
  x = x + 1
End Sub
Sub Inc2(x, y)
  x = x + 1
  y = y + 1
End Sub
Dim a, b
a = 1
Inc (a)
Debug.Print a
Inc(a)
Debug.Print a
Call Inc((a))
Debug.Print a
Call Inc(a)
Debug.Print a
a = 1 : b = 1
Inc2 (a), b
Debug.Print a; b
Inc2 a, (b)
Debug.Print a; b
