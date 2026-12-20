Sub Swap(a, b)
  Dim t
  t = a : a = b : b = t
End Sub
Sub Inc(n)
  n = n + 1
End Sub
Sub IncV(n As Variant)
  n = n + 1
End Sub
Dim x As Integer, y As Integer
x = 1 : y = 2
Swap x, y
Debug.Print x; y
Dim i As Integer, l As Long, d As Double, s As String, b As Boolean
i = 1 : Inc i : Debug.Print i
l = 100000 : Inc l : Debug.Print l
d = 1.5 : Inc d : Debug.Print d
s = "5" : Inc s : Debug.Print s & "|"; TypeName(s)
b = False : Inc b : Debug.Print b
Dim a(2) As Integer
a(1) = 7 : Inc a(1) : Debug.Print a(1)
Dim p As String, q As String
p = "left" : q = "right"
Swap p, q
Debug.Print p; q
i = 10 : IncV i : Debug.Print i
