Function Risky(n)
  Dim a(3)
  Risky = a(n)
End Function
Dim total
total = 1 + Risky(2)
Debug.Print "ok"
total = 1 + _
  Risky(9)
Debug.Print "not reached"
