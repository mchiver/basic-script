Sub Check(x)
  If x < 0 Then
    Debug.Print "negative, leaving"
    Exit Sub
  End If
  Debug.Print "processing"; x
End Sub
Function FirstOver(limit)
  Dim i
  For i = 1 To 100
    FirstOver = i
    If i * i > limit Then Exit Function
  Next
  FirstOver = -1
End Function
Check -1
Check 2
Debug.Print FirstOver(10); FirstOver(50)
