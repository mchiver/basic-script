Dim i, j, row
For i = 1 To 3
  row = ""
  For j = 1 To 3
    If j > i Then Exit For
    row = row & i * j & " "
  Next j
  Debug.Print row
Next i
Debug.Print i; j
