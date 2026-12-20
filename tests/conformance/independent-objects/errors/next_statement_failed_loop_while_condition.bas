On Error Resume Next
Dim z As Long, n As Long
Do
    n = n + 1
    Debug.Print "body " & n
Loop While 1 \ z = 1
Debug.Print "after " & n & " err " & Err.Number
