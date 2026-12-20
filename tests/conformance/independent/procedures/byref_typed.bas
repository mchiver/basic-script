Sub Swap(a As Integer, b As Integer)
  Dim t As Integer
  t = a : a = b : b = t
End Sub
Sub Append(s As String, ByVal suffix As String)
  s = s & suffix
  suffix = "changed"
End Sub
Dim x As Integer, y As Integer
x = 1 : y = 2
Swap x, y
Debug.Print x; y
Dim text As String, tail As String
text = "ab" : tail = "cd"
Append text, tail
Debug.Print text; "/"; tail
