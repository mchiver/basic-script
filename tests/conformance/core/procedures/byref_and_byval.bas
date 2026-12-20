Sub Both(a, ByVal b, ByRef c)
  a = a & "!": b = b & "!": c = c & "!"
End Sub
Sub Typed(ByRef n As Long, ByRef s As String)
  n = n + 1: s = s & "+"
End Sub
Dim x, y, z
x = "x": y = "y": z = "z"
Both x, y, z
Debug.Print x; y; z
Both (x), y, (z)
Debug.Print x; y; z, "parentheses pass a copy"
Both x & "", y, z + ""
Debug.Print x; y; z, "so does an expression"
Call Both(x, y, z)
Debug.Print x; y; z, "Call with parentheses still passes by reference"
Both "literal", "b", "c"

Dim n As Long, s As String, i As Integer, v
n = 1: s = "s": i = 1: v = 1
Typed n, s
Debug.Print n; s
Typed i, s
Debug.Print i; s, "an Integer passed to ByRef Long is a converted copy"
Typed v, s
Debug.Print v; s, "a Variant passed to ByRef Long is aliased"
Typed (n), (s)
Debug.Print n; s

Dim a(2) As Long, va(2), words(1) As String
a(1) = 10: va(1) = 10: words(0) = "w"
Typed a(1), words(0)
Typed va(1), words(0)
Dim ints(2) As Integer
ints(1) = 10
Typed ints(1), words(0)
Debug.Print a(1); va(1); ints(1); words(0), "elements of Long and of Variant arrays alias"

Sub Outer(p As Long)
  Typed p, s
  Inner p
End Sub
Sub Inner(ByRef q As Long)
  q = q * 2
End Sub
n = 5
Outer n
Debug.Print n, "a ByRef parameter passed on stays the same storage"

Function Twice(ByRef k As Long) As Long
  k = k * 2
  Twice = k
End Function
n = 3
Debug.Print Twice(n) + Twice(n); n
