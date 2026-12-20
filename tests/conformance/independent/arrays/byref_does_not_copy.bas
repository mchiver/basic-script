Sub Fill(arr())
  Dim i
  For i = LBound(arr) To UBound(arr)
    arr(i) = i * 2
  Next
End Sub
Sub SetFirst(v)
  v(0) = "changed"
End Sub
Dim a(3)
Fill a
Debug.Print a(0); a(1); a(2); a(3)
Dim x
x = Array(1, 2, 3)
SetFirst x
Debug.Print x(0); x(1)
