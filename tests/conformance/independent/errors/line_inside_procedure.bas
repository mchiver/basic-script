Sub Outer()
  Debug.Print "outer"
  Inner 0
  Debug.Print "not reached"
End Sub
Sub Inner(n)
  Debug.Print "inner"
  Debug.Print 10 / n
End Sub
Debug.Print "start"
Outer
Debug.Print "not reached"
