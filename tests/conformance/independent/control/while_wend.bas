Dim n, s
n = 3
While n > 0
  s = s & n
  n = n - 1
Wend
Debug.Print s
While n > 0
  Debug.Print "never"
Wend
Debug.Print n
