Dim v
v = Array()
Debug.Print IsArray(v)
Debug.Print LBound(v); UBound(v)
Dim item, n
For Each item In v
  n = n + 1
Next
Debug.Print IsEmpty(n)
