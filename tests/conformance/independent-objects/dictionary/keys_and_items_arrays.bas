Dim d As New Dictionary, k, v, i As Long
d.Add "one", 1
d.Add "two", 2
d.Add "three", 3
k = d.Keys
v = d.Items
Debug.Print IsArray(k) & " " & IsArray(v)
Debug.Print LBound(k) & " " & UBound(k) & " " & LBound(v) & " " & UBound(v)
For i = 0 To UBound(k)
    Debug.Print k(i) & "=" & v(i)
Next
