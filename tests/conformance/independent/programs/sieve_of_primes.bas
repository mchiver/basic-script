Const Limit = 60
Dim composite(Limit) As Boolean
Dim i, j, out
For i = 2 To Limit
  If Not composite(i) Then
    out = out & i & " "
    For j = i * i To Limit Step i
      composite(j) = True
    Next
  End If
Next
Debug.Print Trim(out)
