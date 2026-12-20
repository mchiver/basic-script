Function Tag(t)
  Debug.Print "eval "; t
  Tag = t
End Function
Sub Three(a, b, c)
  Debug.Print a; b; c
End Sub
Three Tag("x"), Tag("y"), Tag("z")
Debug.Print Tag(1) + Tag(2) * Tag(3)
