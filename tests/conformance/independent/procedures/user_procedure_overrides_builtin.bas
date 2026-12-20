Function Len(s)
  Len = "custom " & s
End Function
Function Twice(x)
  Twice = x & x
End Function
Debug.Print Len("abc")
Debug.Print Twice(UCase("ab"))
