Function Colour(fruit)
  Select Case fruit
    Case "apple", "cherry"
      Colour = "red"
    Case "banana"
      Colour = "yellow"
    Case "d" To "f"
      Colour = "range"
    Case Is > "x"
      Colour = "late"
    Case Else
      Colour = "unknown"
  End Select
End Function
Debug.Print Colour("apple")
Debug.Print Colour("cherry")
Debug.Print Colour("banana")
Debug.Print Colour("egg")
Debug.Print Colour("zebra")
Debug.Print Colour("Apple")
Debug.Print Colour("kiwi")
