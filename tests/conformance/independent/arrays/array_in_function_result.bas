Function MakeList(n)
  Dim r(), i
  ReDim r(n - 1)
  For i = 0 To n - 1
    r(i) = (i + 1) * 11
  Next
  MakeList = r
End Function
Dim list
list = MakeList(3)
Debug.Print UBound(list); list(0); list(2)
Debug.Print Join(MakeList(4), ",")
