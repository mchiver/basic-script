Function Kind(x)
  Select Case x
    Case Is = 5
      Kind = "five"
    Case -5 To -1
      Kind = "small negative"
    Case 1 To 3, 7 To 9
      Kind = "two ranges"
    Case Is <> 0
      Kind = "non-zero"
    Case Else
      Kind = "zero"
  End Select
End Function
Debug.Print Kind(5); "|"; Kind(-3); "|"; Kind(-5); "|"; Kind(-6); "|"; Kind(2); "|"; Kind(8); "|"; Kind(4); "|"; Kind(0)
Dim v
Select Case v
  Case 0
    Debug.Print "empty is zero"
  Case Else
    Debug.Print "else"
End Select
Select Case Null
  Case 0
    Debug.Print "zero"
  Case Null
    Debug.Print "null"
  Case Else
    Debug.Print "null falls to else"
End Select
