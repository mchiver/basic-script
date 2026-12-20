On Error Resume Next
Dim z As Long, x As Long
x = 5
x = 10 \ z
Debug.Print x
Debug.Print Err.Number
x = 7
Debug.Print Err.Number
Err.Clear
Debug.Print Err.Number
Debug.Print x
