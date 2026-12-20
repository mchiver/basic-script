Dim a, b, c, i, ok
Randomize 42
a = Rnd
b = Rnd
Randomize 42
Debug.Print a = Rnd
Debug.Print b = Rnd
ok = True
For i = 1 To 200
  c = Rnd
  If c < 0 Or c >= 1 Then ok = False
Next
Debug.Print ok
Debug.Print a <> b
Debug.Print TypeName(Rnd)
Debug.Print Rnd() < 1
