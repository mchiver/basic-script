Dim n, i, count, stepSize
n = 3 : stepSize = 1
For i = 1 To n Step stepSize
  n = 10
  stepSize = 5
  count = count + 1
Next
Debug.Print count; i; n
Function Limit()
  Debug.Print "limit evaluated"
  Limit = 3
End Function
For i = 1 To Limit()
  Debug.Print i
Next
