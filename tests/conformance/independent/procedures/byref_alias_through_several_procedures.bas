Sub Inc(n)
  n = n + 1.4
End Sub
Sub Pass1(a)
  Pass2 a
End Sub
Sub Pass2(b)
  Inc b
  Inc b
End Sub
Dim i As Integer, arr(2) As Long, d As Double
i = 1
Pass1 i
Debug.Print i
arr(1) = 10
Pass1 arr(1)
Debug.Print arr(1)
d = 1
Pass1 d
Debug.Print d
Pass1 (i)
Debug.Print i
