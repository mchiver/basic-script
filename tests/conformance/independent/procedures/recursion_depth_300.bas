Function Depth(n)
  If n = 0 Then
    Depth = 0
  Else
    Depth = 1 + Depth(n - 1)
  End If
End Function
Debug.Print Depth(300)
