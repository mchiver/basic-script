Function Add(a, b)
  Add = a + b
End Function
Function Twice(x)
  Twice = Add(x, x)
End Function
Function Pick(arr, i)
  Pick = arr(i)
End Function
Dim data
data = Array(1, 2, 3, 4)
Debug.Print Add(Twice(Add(1, 2)), Pick(data, Add(1, 1)) * Twice(2))
Debug.Print data(Add(0, Pick(data, 0))) + Twice(data(3))
Debug.Print Twice(Twice(Twice(Twice(1))))
Debug.Print Len(UCase(Left("abc" & Add("d", "e"), Twice(2))))
