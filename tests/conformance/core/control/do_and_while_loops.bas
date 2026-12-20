Dim n
n = 0
Do While n < 3: n = n + 1: Loop
Debug.Print "Do While"; n
n = 0
Do Until n >= 3: n = n + 1: Loop
Debug.Print "Do Until"; n
n = 10
Do
  n = n + 1
Loop While n < 3
Debug.Print "Loop While runs once:"; n
n = 10
Do
  n = n + 1
Loop Until n > 3
Debug.Print "Loop Until runs once:"; n
n = 10
Do While n < 3
  Debug.Print "never"
Loop
Do Until n > 3
  Debug.Print "never"
Loop
n = 0
Do
  n = n + 1
  If n = 5 Then Exit Do
Loop
Debug.Print "Exit Do at"; n
n = 0
While n < 4
  n = n + 1
Wend
Debug.Print "While"; n
Dim i, j, found
For i = 1 To 5
  j = 0
  Do
    j = j + 1
    If i * j = 12 Then found = i & "x" & j: Exit Do
    If j > 10 Then Exit Do
  Loop
  If Not IsEmpty(found) Then Exit For
Next
Debug.Print found; i
n = 0
Do
  Do
    n = n + 1
    If n Mod 3 = 0 Then Exit Do
  Loop
  Debug.Print n;
Loop Until n >= 9
Debug.Print
i = 0
While i < 3
  i = i + 1
  j = 0
  Do While True
    j = j + 1
    If j >= i Then Exit Do
  Loop
  Debug.Print j;
Wend
Debug.Print
