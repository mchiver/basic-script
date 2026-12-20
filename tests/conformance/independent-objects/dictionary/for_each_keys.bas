Dim d As New Dictionary, k, total As Long
For Each k In d
    Debug.Print "never"
Next
d.Add "x", 10
d.Add "y", 20
d.Add "z", 30
For Each k In d
    Debug.Print k & " -> " & d(k)
    total = total + d(k)
Next
Debug.Print total
Debug.Print d.Count
