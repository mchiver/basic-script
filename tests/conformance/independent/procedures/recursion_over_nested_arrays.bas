Function SumTree(node)
  Dim child
  If IsArray(node) Then
    SumTree = 0
    For Each child In node
      SumTree = SumTree + SumTree(child)
    Next
  Else
    SumTree = node
  End If
End Function
Function Depth(node)
  Dim child, d, best
  If Not IsArray(node) Then
    Depth = 0
    Exit Function
  End If
  best = 0
  For Each child In node
    d = Depth(child)
    If d > best Then best = d
  Next
  Depth = best + 1
End Function
Dim tree
tree = Array(1, Array(2, 3, Array(4, Array(5))), 6, Array(), Array(Array(7)))
Debug.Print SumTree(tree)
Debug.Print Depth(tree)
Debug.Print SumTree(5); Depth(5)
