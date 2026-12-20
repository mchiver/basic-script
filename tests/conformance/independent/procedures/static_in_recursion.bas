Function Visit(n)
  Static depth, maxDepth
  depth = depth + 1
  If depth > maxDepth Then maxDepth = depth
  If n > 0 Then Visit n - 1
  depth = depth - 1
  Visit = maxDepth
End Function
Debug.Print Visit(3)
Debug.Print Visit(1)
