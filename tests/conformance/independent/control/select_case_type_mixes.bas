Function Kind(v)
  Select Case v
    Case "10"
      Kind = "ten"
    Case True
      Kind = "true"
    Case Is < 0
      Kind = "negative"
    Case 2.5
      Kind = "two and a half"
    Case Else
      Kind = "else"
  End Select
End Function
Debug.Print Kind(10)
Debug.Print Kind("10")
Debug.Print Kind(-1)
Debug.Print Kind(-5)
Debug.Print Kind(2.5)
Debug.Print Kind("2.5")
Debug.Print Kind(0)
