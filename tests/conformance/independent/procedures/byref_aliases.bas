Dim g
Sub ShowAlias(x)
  g = 5
  Debug.Print x
  x = 7
  Debug.Print g
End Sub
Sub Outer(p)
  Middle p
End Sub
Sub Middle(q)
  Inner q
End Sub
Sub Inner(r)
  r = r & "+inner"
End Sub
Sub SetTo(x, ByVal v)
  x = v
End Sub
g = 1
ShowAlias g
Dim s
s = "start"
Outer s
Debug.Print s
Dim i, seen
For i = 1 To 5
  seen = seen & i
  If i = 2 Then SetTo i, 4
Next
Debug.Print seen
