Dim n
n = 0
Do While n < 3
  n = n + 1
  Debug.Print n;
Loop
Debug.Print
Do While n < 3
  Debug.Print "never"
Loop
Do While False
  Debug.Print "never"
Loop
Debug.Print n
