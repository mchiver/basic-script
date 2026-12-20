Dim x
x = 5
If x > 3 Then
  Debug.Print "big"
End If
If x > 10 Then
  Debug.Print "huge"
Else
  Debug.Print "not huge"
End If
If x < 0 Then
  Debug.Print "negative"
ElseIf x = 0 Then
  Debug.Print "zero"
ElseIf x < 10 Then
  Debug.Print "small"
ElseIf x < 100 Then
  Debug.Print "medium"
Else
  Debug.Print "large"
End If
If x = 5 Then ' comment after Then
  Debug.Print "five"
End If
If x = 1 Then
ElseIf x = 5 Then
  Debug.Print "empty branch skipped"
End If
