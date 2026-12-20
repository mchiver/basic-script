Function Greet$(who$)
  Greet$ = "Hi " & who$
End Function
Function Twice%(n%)
  Twice = n * 2
End Function
Debug.Print Greet("Bo")
Debug.Print Greet$("Al")
Debug.Print Twice%(4)
