Sub AddTen(n As Integer)
  n = n + 10
  Debug.Print "inside"; n
End Sub
Dim longs(2) As Long, ints(2) As Integer
longs(0) = 1
ints(0) = 1
AddTen longs(0)
AddTen ints(0)
Debug.Print longs(0); ints(0)
Dim s As String
s = "5"
AddTen s
Debug.Print s
