Select Case 8
  Case 1: Debug.Print "one"
  Case 8: Debug.Print "eight matches before the bad case is reached"
  Case "text": Debug.Print "never"
End Select
Select Case 9
  Case 1: Debug.Print "one"
  Case "text": Debug.Print "a number cannot be compared with a word"
End Select
