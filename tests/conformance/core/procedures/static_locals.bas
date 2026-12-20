Function NextId() As Long
  Static id As Long
  id = id + 1
  NextId = id
End Function
Sub Remember(word)
  Static words As String, count As Integer
  Dim fresh
  fresh = fresh + 1
  count = count + 1
  words = words & word & " "
  Debug.Print count; fresh; " "; words
End Sub
Function History(v)
  Static seen(2)
  Static at
  seen(at Mod 3) = v
  at = at + 1
  History = seen(0) & "," & seen(1) & "," & seen(2)
End Function
Debug.Print NextId(); NextId(); NextId()
Remember "one"
Remember "two"
Remember "three"
Debug.Print History("a"); " "; History("b"); " "; History("c"); " "; History("d")
Function Fib(n) As Long
  Static depth As Long, deepest As Long
  depth = depth + 1
  If depth > deepest Then deepest = depth
  If n < 2 Then Fib = n Else Fib = Fib(n - 1) + Fib(n - 2)
  depth = depth - 1
  If depth = 0 Then Debug.Print "deepest call:"; deepest
End Function
Debug.Print Fib(10)
