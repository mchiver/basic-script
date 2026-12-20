Dim v
v = Null
Debug.Print IsNull(v)
Debug.Print IsNull(v + 1)
Debug.Print IsNull(v * 2)
Debug.Print IsNull(-v)
Debug.Print IsNull(v = 1)
Debug.Print IsNull(v = Null)
Debug.Print IsNull(v < 5)
Debug.Print "[" & v & "]"
Debug.Print TypeName(v)
Debug.Print v
If v = Null Then Debug.Print "then" Else Debug.Print "else"
If v Then Debug.Print "then" Else Debug.Print "else"
If v <> 1 Then Debug.Print "then" Else Debug.Print "else"
