Debug.Print Abs(-3.5); Abs(3.5); Sgn(-9); Sgn(0); Sgn(0.1)
Debug.Print Int(2.7); Int(-2.7); Fix(2.7); Fix(-2.7); Int(5); Fix(-5)
Debug.Print Sqr(144); Sqr(2) * Sqr(2) = 2; Round(Sqr(2) * Sqr(2), 10)
Debug.Print Round(2.5); Round(3.5); Round(-0.5); Round(0.125, 2); Round(0.135, 2); Round(1234.5678, 2); Round(-2.567, 1)
Debug.Print Exp(0); Round(Exp(1), 5); Log(1); Round(Log(10), 5); Round(Exp(Log(20)), 8)
Dim pi
pi = 4 * Atn(1)
Debug.Print Round(pi, 6); Round(Sin(pi / 6), 6); Round(Cos(pi / 3), 6); Round(Tan(pi / 4), 6); Round(Atn(1), 6)
Debug.Print 10 \ 3; 10 Mod 3; 10 / 4; 2 ^ 0.5 = Sqr(2); 27 ^ (1 / 3)
Debug.Print CInt(0.5); CInt(1.5); CInt(2.5); CInt(-0.5); CInt(-1.5); CLng(1E9 + 0.5)
Function Hypotenuse(a, b)
  Hypotenuse = Sqr(a ^ 2 + b ^ 2)
End Function
Debug.Print Hypotenuse(3, 4); Hypotenuse(5, 12)
Function Log10(x)
  Log10 = Log(x) / Log(10)
End Function
Debug.Print Round(Log10(1000), 10); Int(Log10(12345)) + 1
Randomize 7
Dim i, r, ok
ok = True
For i = 1 To 100
  r = Int(Rnd * 6) + 1
  If r < 1 Or r > 6 Then ok = False
Next
Debug.Print ok
