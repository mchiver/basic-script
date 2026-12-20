Dim i As Long, v, n As Long
GoTo Inside
For i = 1 To 3
Inside:
    n = n + 1
    Debug.Print "for body " & n
Next
Debug.Print "after for"
GoTo Inside2
For Each v In Array(1, 2, 3)
Inside2:
    n = n + 1
    Debug.Print "each body " & n
Next
Debug.Print "after each " & Err.Number
