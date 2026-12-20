Dim memo(50)
Function Fib(n)
  If n < 2 Then
    Fib = n
  ElseIf Not IsEmpty(memo(n)) Then
    Fib = memo(n)
  Else
    Fib = Fib(n - 1) + Fib(n - 2)
    memo(n) = Fib
  End If
End Function
Function NextId() As Long
  Static last As Long
  last = last + 1
  NextId = last
End Function
Debug.Print Fib(30); " "; Fib(50)
Dim i, ids
For i = 1 To 3
  ids = ids & NextId() & ","
Next
Debug.Print ids
