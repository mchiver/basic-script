Sub Collect(n, acc)
  If n = 0 Then Exit Sub
  acc = acc & n
  Collect n - 1, acc
End Sub
Dim s
Collect 4, s
Debug.Print s
