Dim x
x = "module"
Sub Shadow()
  Dim x
  x = "local"
  Debug.Print x
End Sub
Sub NoShadow()
  Debug.Print x
  x = "changed"
End Sub
Shadow
Debug.Print x
NoShadow
Debug.Print x
