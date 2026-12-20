Dim i, total
Again:
i = i + 1
If i Mod 2 = 0 Then GoTo Again
total = total + i
If i < 9 Then GoTo Again
Debug.Print i; total

Function FirstOver(ByVal limit)
    Dim n
    n = 1
Doubling:
    n = n * 2
    If n <= limit Then GoTo Doubling
    FirstOver = n
End Function
Debug.Print FirstOver(100)
