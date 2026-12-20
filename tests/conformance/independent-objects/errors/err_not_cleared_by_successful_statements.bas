On Error Resume Next
Dim z As Long, i As Long
z = 1 \ z
For i = 1 To 3
    z = z + i
Next
Debug.Print z & " " & Err.Number
If Err.Number <> 0 Then Debug.Print "still set"
Err.Clear
Debug.Print Err.Number
