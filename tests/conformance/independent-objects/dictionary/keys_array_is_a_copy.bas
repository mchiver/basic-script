Dim d As New Dictionary, k
d.Add "a", 1
d.Add "b", 2
k = d.Keys
k(0) = "changed"
d.Add "c", 3
Debug.Print UBound(k)
Debug.Print Join(d.Keys, ",")
