Function Add(a, b, Optional c = 0)
  Add = a + b + c
End Function
Dim r
Debug.Print Add(1, 2)
r = Add(1)
Debug.Print "not reached"
