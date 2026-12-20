Main
Debug.Print Later(2)
Sub Main()
  Debug.Print "main"
  Helper
End Sub
Sub Helper()
  Debug.Print "helper"
End Sub
Function Later(x)
  Later = x * 21
End Function
