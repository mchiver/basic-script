Dim n As Long
GoTo Start1
Debug.Print "never"
Start1: n = n + 1 : Debug.Print "n is " & n
If n < 2 Then GoTo Start1
Finish: Debug.Print "end"
