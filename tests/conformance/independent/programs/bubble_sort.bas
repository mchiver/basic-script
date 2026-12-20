Sub Sort(a())
  Dim i, j, t
  For i = LBound(a) To UBound(a) - 1
    For j = LBound(a) To UBound(a) - 1 - (i - LBound(a))
      If a(j) > a(j + 1) Then
        t = a(j) : a(j) = a(j + 1) : a(j + 1) = t
      End If
    Next j
  Next i
End Sub
Dim nums(1 To 8), k
For k = 1 To 8
  nums(k) = (k * 37) Mod 11
Next
Debug.Print Join(nums, " ")
Sort nums
Debug.Print Join(nums, " ")
