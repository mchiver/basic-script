Sub A()
  Static n As Integer
  n = n + 1
  Debug.Print "A"; n
End Sub
Sub B()
  Static n As Integer
  n = n + 10
  Debug.Print "B"; n
End Sub
A
B
A
B
