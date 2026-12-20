Dim i, n, trace
n = 0
Do
  n = n + 1
  For i = 1 To 5
    If i = 3 Then Exit For
    trace = trace & n & i & " "
  Next
  If n = 2 Then Exit Do
Loop
Debug.Print trace
Debug.Print n; i
