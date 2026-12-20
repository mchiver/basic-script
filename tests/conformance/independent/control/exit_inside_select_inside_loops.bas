Dim i, n, out
For i = 1 To 10
  Select Case i
    Case 3
      out = out & "three "
    Case 5
      Exit For
    Case Else
      out = out & i & " "
  End Select
Next
Debug.Print out; i
n = 0
Do
  n = n + 1
  Select Case n
    Case Is > 3
      Exit Do
  End Select
Loop
Debug.Print n
Function FirstBig(limit)
  Dim k
  For k = 1 To 100
    Select Case k * k
      Case Is > limit
        FirstBig = k
        Exit Function
    End Select
  Next
End Function
Debug.Print FirstBig(50)
