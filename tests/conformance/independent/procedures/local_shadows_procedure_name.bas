Sub Helper()
  Debug.Print "helper sub"
End Sub
Function Value()
  Value = "value function"
End Function
Sub Test()
  Dim Value
  Value = "local"
  Debug.Print Value
  Helper
End Sub
Test
Debug.Print Value()
