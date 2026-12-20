Function Describe(v)
  Select Case v
    Case 1
      Describe = "one"
    Case 2, 3
      Describe = "two or three"
    Case 4 To 6
      Describe = "four to six"
    Case Is >= 100
      Describe = "big"
    Case 7, 9 To 10, Is < 0
      Describe = "mixed list"
    Case Else
      Describe = "something else"
  End Select
End Function
Dim v
For Each v In Array(1, 2, 3, 4, 5.5, 6, 7, 8, 9.5, 10, -3, 100, 250, "1")
  Debug.Print v; "="; Describe(v)
Next
Dim calls
Function Counted()
  calls = calls + 1
  Counted = 5
End Function
Select Case Counted()
  Case 1: Debug.Print "no"
  Case 5: Debug.Print "first match"
  Case 5: Debug.Print "second match never runs"
  Case Else: Debug.Print "no"
End Select
Debug.Print "evaluated"; calls; "time"
Select Case "b"
  Case "a" To "c": Debug.Print "between a and c"
End Select
Select Case 3
  Case 1
  Case 3
  Case Else: Debug.Print "not here"
End Select
Select Case 0
End Select
Select Case True
  Case 5 > 10: Debug.Print "no"
  Case 5 > 1: Debug.Print "Select Case True"
End Select
