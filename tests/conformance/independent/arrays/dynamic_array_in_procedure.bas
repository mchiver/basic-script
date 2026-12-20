Function Evens(limit)
  Dim result(), count, i
  count = 0
  For i = 1 To limit
    If i Mod 2 = 0 Then
      ReDim Preserve result(count)
      result(count) = i
      count = count + 1
    End If
  Next
  Evens = result
End Function
Dim e
e = Evens(9)
Debug.Print UBound(e); ":"; Join(e, ",")
Debug.Print Join(Evens(4), ",")
