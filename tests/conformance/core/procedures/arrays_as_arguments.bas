Sub Fill(values() As Long, ByVal n As Long)
  Dim i
  ReDim values(1 To n)
  For i = 1 To n: values(i) = i * i: Next
End Sub
Function Total(values() As Long) As Long
  Dim i
  For i = LBound(values) To UBound(values): Total = Total + values(i): Next
End Function
Sub DoubleAll(list)
  Dim i
  For i = LBound(list) To UBound(list): list(i) = list(i) * 2: Next
End Sub
Sub ByValue(ByVal list)
  list(0) = "changed in the copy"
End Sub
Function Largest(list)
  Dim v
  For Each v In list
    If IsEmpty(Largest) Or v > Largest Then Largest = v
  Next
End Function
Dim squares() As Long, fixed(2) As Long, v, i
Fill squares, 4
Debug.Print LBound(squares); UBound(squares); squares(4); Total(squares)
DoubleAll squares
Debug.Print squares(1); squares(4); Total(squares)
fixed(0) = 1: fixed(1) = 2: fixed(2) = 3
DoubleAll fixed
Debug.Print fixed(0); fixed(1); fixed(2)
v = Array(5, 9, 2)
DoubleAll v
Debug.Print v(0); v(1); v(2); Largest(v); Largest(squares)
ByValue v
Debug.Print v(0)
DoubleAll (v)
Debug.Print v(0), "an array in parentheses is passed as a copy"
Fill squares, 2
Debug.Print UBound(squares); Total(squares)
