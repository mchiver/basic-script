Dim d As New Dictionary, i As Long, n As Integer
For i = 1 To 3
    d(i * 10) = i
Next
n = 20
Debug.Print d(n)
Debug.Print d.Exists(30) & " " & d.Exists(31)
Debug.Print d(10) + d(20) + d(30)
d.Remove 10
Debug.Print d.Count
