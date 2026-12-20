Dim i As Integer, j As Integer, l As Long
i = 32767: j = 2
l = i * j + i
Debug.Print l
Debug.Print i + 1
Debug.Print (i + 1) * 1000000
l = 2147483647
Debug.Print l + 1
Debug.Print "now the assignment"
i = i + 1
Debug.Print "not reached"
