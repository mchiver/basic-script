On Error Resume Next
Dim i As Long, z As Long, n As Long
For i = 1 To 10 \ z
    n = n + 1
    Debug.Print "body " & n & " err " & Err.Number
Next
Debug.Print "after " & n & " err " & Err.Number
