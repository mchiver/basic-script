Function Tag(t)
  Debug.Print "eval "; t
  Tag = t
End Function
Debug.Print IIf(True, "yes", "no")
Debug.Print IIf(False, "yes", "no")
Debug.Print IIf(5 > 3, 1, 2) + 10
Debug.Print IIf(0, "t", "f"); IIf(7, "t", "f")
Debug.Print IIf(True, Tag("a"), Tag("b"))
Debug.Print IIf(False, Tag("c"), Tag("d"))
Debug.Print IIf(Null, "t", "f")
