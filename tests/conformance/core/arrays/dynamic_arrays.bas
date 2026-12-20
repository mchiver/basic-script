Dim list() As String, n As Long, i
Debug.Print IsArray(list)
ReDim list(2)
list(0) = "a": list(1) = "b": list(2) = "c"
ReDim Preserve list(4)
list(4) = "e"
Debug.Print Join(list, ","); UBound(list)
ReDim Preserve list(1)
Debug.Print Join(list, ","); UBound(list)
ReDim list(1 To 3)
Debug.Print "["; Join(list, ","); "]"; LBound(list); UBound(list)
n = 0
ReDim list(0)
For i = 1 To 10
  If n > UBound(list) Then ReDim Preserve list(UBound(list) * 2 + 1)
  list(n) = "item" & i
  n = n + 1
Next
ReDim Preserve list(n - 1)
Debug.Print UBound(list); list(0); list(9)
Dim table() As Long
ReDim table(1 To 2, 1 To 2)
table(1, 1) = 11: table(2, 1) = 21: table(1, 2) = 12: table(2, 2) = 22
ReDim Preserve table(1 To 2, 1 To 3)
table(2, 3) = 23
Debug.Print table(1, 1); table(2, 1); table(1, 2); table(2, 2); table(1, 3); table(2, 3)
Erase list
ReDim list(1)
Debug.Print "["; list(0); "]"
Dim v
ReDim v(2)
v(2) = "a Variant can be redimensioned too"
Debug.Print v(2); TypeName(v)
ReDim undeclared(3)
undeclared(3) = "ReDim declares"
Debug.Print undeclared(3); UBound(undeclared)
