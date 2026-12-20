Function Countdown(n)
  ' The function's own name without parentheses is the return variable.
  Countdown = ""
  Do While n > 0
    Countdown = Countdown & n
    n = n - 1
  Loop
  If Len(Countdown) = 0 Then Countdown = "nothing"
End Function
Function Factorial(n)
  ' With an argument list it is a recursive call.
  If n <= 1 Then
    Factorial = 1
  Else
    Factorial = n * Factorial(n - 1)
  End If
End Function
Function Typed() As Integer
  Typed = 2.5
  Typed = Typed + 0.6
End Function
Function NoAssignment()
End Function
Function Defaults(which)
  If which = 1 Then Defaults = DefaultLong() & "|" & DefaultString() & "|" & DefaultBool() & "|" & DefaultDate()
End Function
Function DefaultLong() As Long
End Function
Function DefaultString() As String
End Function
Function DefaultBool() As Boolean
End Function
Function DefaultDate() As Date
End Function
Function Pair()
  Pair = Array("left", "right")
End Function
Debug.Print Countdown(5); " "; Countdown(0)
Debug.Print Factorial(10); Factorial(1); Factorial(0)
Debug.Print Typed(); TypeName(Typed)
Debug.Print IsEmpty(NoAssignment()); IsEmpty(NoAssignment)
Debug.Print Defaults(1)
Debug.Print Pair()(1); Pair()(0); UBound(Pair)
Countdown 3
Call Factorial(3)
Debug.Print "a function may be called as a statement"
