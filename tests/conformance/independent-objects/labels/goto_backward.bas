Dim n As Long
Again:
n = n + 1
Debug.Print "pass " & n
If n < 3 Then GoTo Again
Debug.Print "done"
