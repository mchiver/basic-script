Dim i, n
For i = 5 To 1
  n = n + 1
Next
Debug.Print IsEmpty(n); i
For i = 1 To 0
  Debug.Print "never"
Next
Debug.Print i
