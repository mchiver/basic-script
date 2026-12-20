Function Gcd(ByVal a, ByVal b)
  Do While b <> 0
    Dim t
    t = b
    b = a Mod b
    a = t
  Loop
  Gcd = a
End Function
Function CollatzSteps(ByVal n)
  Dim steps
  steps = 0
  Do Until n = 1
    If n Mod 2 = 0 Then n = n \ 2 Else n = 3 * n + 1
    steps = steps + 1
  Loop
  CollatzSteps = steps
End Function
Debug.Print Gcd(48, 18); " "; Gcd(17, 5); " "; Gcd(100, 75); " "; Gcd(7, 0)
Debug.Print CollatzSteps(1); " "; CollatzSteps(6); " "; CollatzSteps(27)
