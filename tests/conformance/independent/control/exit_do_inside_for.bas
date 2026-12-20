Dim i, n
Do
  n = n + 1
  For i = 1 To 5
    If i = 2 Then Exit Do
  Next
  Debug.Print "not reached"
Loop
Debug.Print n; i
Do
  For i = 1 To 3
    Do
      Exit For
    Loop
    Debug.Print "not reached"
  Next
  Exit Do
Loop
Debug.Print "done"; i
