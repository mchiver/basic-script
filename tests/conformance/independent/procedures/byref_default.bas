Sub Inc(x)
  x = x + 1
End Sub
Sub IncRef(ByRef x)
  x = x + 1
End Sub
Sub IncVal(ByVal x)
  x = x + 1
  Debug.Print "inside"; x
End Sub
Dim a
a = 1
Inc a
Debug.Print a
IncRef a
Debug.Print a
IncVal a
Debug.Print a
Call Inc(a)
Debug.Print a
