Dim calls
Function NextValue()
  calls = calls + 1
  NextValue = 5
End Function
Select Case NextValue()
  Case 1 To 10
    Debug.Print "first"
  Case 5
    Debug.Print "second"
  Case Is > 0
    Debug.Print "third"
  Case Else
    Debug.Print "else"
End Select
Debug.Print calls
