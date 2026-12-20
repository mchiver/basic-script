Sub QuickSort(a(), ByVal lo, ByVal hi)
  Dim i, j, pivot, t
  If lo >= hi Then Exit Sub
  pivot = a((lo + hi) \ 2)
  i = lo : j = hi
  Do While i <= j
    Do While a(i) < pivot : i = i + 1 : Loop
    Do While a(j) > pivot : j = j - 1 : Loop
    If i <= j Then
      t = a(i) : a(i) = a(j) : a(j) = t
      i = i + 1 : j = j - 1
    End If
  Loop
  QuickSort a, lo, j
  QuickSort a, i, hi
End Sub
Dim words()
words = Split("pear apple fig banana cherry date apple kiwi", " ")
QuickSort words, 0, UBound(words)
Debug.Print Join(words, ",")
Dim n(19), k
For k = 0 To 19
  n(k) = (k * 7919) Mod 101
Next
QuickSort n, 0, 19
Debug.Print Join(n, " ")
