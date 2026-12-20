Dim x, lo
x = 12 : lo = 10
Select Case x
  Case lo - 5 : Debug.Print "five"
  Case lo + 2 : Debug.Print "twelve"
  Case Else : Debug.Print "else"
End Select
Select Case True
  Case x < 10 : Debug.Print "under ten"
  Case x < 20 : Debug.Print "under twenty"
  Case Else : Debug.Print "big"
End Select
Select Case x Mod 5
  Case 0
    Debug.Print "multiple"
  Case Is <> 0
    Debug.Print "remainder"; x Mod 5
End Select
