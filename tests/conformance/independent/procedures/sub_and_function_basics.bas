Sub Greet(who)
  Debug.Print "Hello, " & who
End Sub
Function Add(a, b)
  Add = a + b
End Function
Function Pi()
  Pi = 3.14
End Function
Greet "World"
Call Greet("Again")
Debug.Print Add(2, 3)
Debug.Print Add(Add(1, 2), Add(3, 4))
Debug.Print Pi() * 2
Debug.Print Pi
Dim r
r = Add("a", "b")
Debug.Print r
