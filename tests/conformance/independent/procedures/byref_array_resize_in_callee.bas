Sub Grow(a())
  ReDim Preserve a(UBound(a) + 2)
  a(UBound(a)) = "new"
End Sub
Sub Replace2(v)
  v = Array("x", "y", "z")
End Sub
Sub Wipe(a())
  Erase a
End Sub
Dim items()
ReDim items(1)
items(0) = "first"
Grow items
Debug.Print UBound(items); items(0); items(3)
Dim list
list = Array(1)
Replace2 list
Debug.Print UBound(list); list(2)
Wipe items
ReDim items(0)
Debug.Print UBound(items); IsEmpty(items(0))
