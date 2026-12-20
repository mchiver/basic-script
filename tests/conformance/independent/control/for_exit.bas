Dim i
For i = 1 To 10
  If i = 4 Then Exit For
  Debug.Print i;
Next
Debug.Print
Debug.Print i
For i = 1 To 3
  Exit For
Next
Debug.Print i
