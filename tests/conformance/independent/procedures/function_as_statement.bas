Function Noisy(x)
  Debug.Print "noisy"; x
  Noisy = x * 2
End Function
Noisy 1
Call Noisy(2)
Noisy(3)
Dim r
r = Noisy(4)
Debug.Print r
