Function Fact(n)
  If n <= 1 Then
    Fact = 1
  Else
    Fact = n * Fact(n - 1)
  End If
End Function
Function Fib(n)
  If n < 2 Then Fib = n Else Fib = Fib(n - 1) + Fib(n - 2)
End Function
Sub CountDown(n)
  If n = 0 Then Exit Sub
  Debug.Print n;
  CountDown n - 1
End Sub
Debug.Print Fact(5); " "; Fact(10); " "; Fact(0)
Debug.Print Fib(10); " "; Fib(20)
CountDown 3
Debug.Print
Debug.Print Fact(20)
