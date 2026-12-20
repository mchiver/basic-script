On Error Resume Next
Dim z As Long, i As Long
For i = 1 To 10 \ z
    Debug.Print "in body, err " & Err.Number
    Exit For
Next
Debug.Print "after"
