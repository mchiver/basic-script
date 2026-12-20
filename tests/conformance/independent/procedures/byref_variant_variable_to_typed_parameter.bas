Sub AddTen(n As Integer)
  n = n + 10
End Sub
Dim v
v = 1
AddTen v
Debug.Print v
undeclared = 5
AddTen undeclared
Debug.Print undeclared
Dim items(2)
items(1) = 100
AddTen items(1)
Debug.Print items(1)
