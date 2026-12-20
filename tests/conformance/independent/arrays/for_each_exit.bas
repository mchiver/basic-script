Dim item, found
For Each item In Array(3, 6, 9, 12)
  If item > 5 Then
    found = item
    Exit For
  End If
Next
Debug.Print found; item
