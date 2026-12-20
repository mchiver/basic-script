On Error Resume Next
Dim z As Long, n As Long
While 10 \ z > 1
    n = n + 1
    Debug.Print "body " & n & " err " & Err.Number
    z = 20
Wend
Debug.Print "after " & n
