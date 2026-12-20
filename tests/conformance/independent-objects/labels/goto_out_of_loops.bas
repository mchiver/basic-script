Dim i As Long, j As Long
For i = 1 To 3
    For j = 1 To 3
        If i * j = 4 Then GoTo Found
    Next
Next
Debug.Print "not found"
Found:
Debug.Print "found at " & i & "," & j
Dim n As Long
Do
    n = n + 1
    If n = 5 Then GoTo Out1
Loop
Out1:
Debug.Print n
