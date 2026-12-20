Dim x
x = 7
Select Case x
  Case 1
    Debug.Print "one"
  Case 2
    Debug.Print "two"
End Select
Debug.Print "after"
Select Case x
  Case Else
    Debug.Print "only else"
End Select
Select Case x
End Select
Debug.Print "end"
