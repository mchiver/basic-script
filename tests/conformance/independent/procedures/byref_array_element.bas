Sub Inc(x)
  x = x + 1
End Sub
Sub Swap(a, b)
  Dim t
  t = a : a = b : b = t
End Sub
Dim arr(2), i
arr(0) = 10 : arr(1) = 20 : arr(2) = 30
Inc arr(1)
Debug.Print arr(1)
i = 2
Inc arr(i)
Debug.Print arr(2)
Swap arr(0), arr(2)
Debug.Print arr(0); ","; arr(1); ","; arr(2)
Inc (arr(1))
Debug.Print arr(1)
