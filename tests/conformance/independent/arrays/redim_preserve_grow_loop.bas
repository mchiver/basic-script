Dim items()
Dim i
For i = 0 To 4
  ReDim Preserve items(i)
  items(i) = i * i
Next
Debug.Print UBound(items)
Debug.Print Join(items, " ")
