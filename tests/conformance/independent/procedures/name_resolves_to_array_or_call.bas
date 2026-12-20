Function Pick(v, i)
  Pick = v(i)
End Function
Function Square(n)
  Square = n * n
End Function
Dim data, table(3)
data = Array(10, 20, 30)
table(2) = "two"
Debug.Print data(1); Square(3); table(2)
Debug.Print Pick(data, 2)
Debug.Print Square(data(0))
Debug.Print data(Square(1))
