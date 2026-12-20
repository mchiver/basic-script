Dim a(5), i
For i = 0 To 5
  a(i) = "e" & i
Next
Debug.Print a(1.4); a(1.5); a(2.5); a(0.5); a(3.5)
Debug.Print a("3"); a(" 4 ")
Dim n As Double
n = 4.6
Debug.Print a(n)
a(4.5) = "set"
Debug.Print a(4)
