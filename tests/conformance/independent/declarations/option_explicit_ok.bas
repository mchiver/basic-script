Option Explicit
Dim a As Integer
Const K = 3
Public p
Sub S(x)
  Dim y
  y = x + a + K
  p = y
End Sub
a = 1
S 2
Debug.Print p
Debug.Print Len("abc"); vbTab = Chr(9)
