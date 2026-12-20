Option Explicit
Const Title = "ok"
Dim n As Integer
Function Twice(x)
  Twice = x * 2
End Function
n = Twice(4)
If n = 8 Then Debug.Print Title; n
