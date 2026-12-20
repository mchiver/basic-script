Dim i, total
For i = 1 To 200000
  total = total + i Mod 7
Next
Debug.Print total
Dim n
Do While n < 100000
  n = n + 1
Loop
Debug.Print n
