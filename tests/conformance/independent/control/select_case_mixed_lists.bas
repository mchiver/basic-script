Function Kind(x)
  Select Case x
    Case 1, 3 To 5, Is > 100
      Kind = "A"
    Case Is < 0, 50
      Kind = "B"
    Case 2, 6 To 8
      Kind = "C"
    Case Else
      Kind = "-"
  End Select
End Function
Debug.Print Kind(1); Kind(2); Kind(3); Kind(5); Kind(6); Kind(8); Kind(9)
Debug.Print Kind(-1); Kind(50); Kind(100); Kind(101); Kind(4.5); Kind(5.5)
