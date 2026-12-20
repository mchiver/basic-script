Option Base 1
Dim v, i, s
v = Array("a", "b", "c")
For i = LBound(v) To UBound(v)
  s = s & i & v(i)
Next
Debug.Print s
Debug.Print Join(v, "-")
Dim item
s = ""
For Each item In v
  s = s & item
Next
Debug.Print s
Dim d()
ReDim d(2)
Debug.Print LBound(d); UBound(d)
