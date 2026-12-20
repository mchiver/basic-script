Dim n
n = 3
While n
  Debug.Print n;
  n = n - 1
Wend
Debug.Print
While Null
  Debug.Print "never"
Wend
Do While Null
  Debug.Print "never"
Loop
Do
  n = n + 1
Loop While Null
Debug.Print n
