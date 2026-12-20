On Error Resume Next
Error 11
Debug.Print Err.Number & " " & Err.Description
Error 700
Debug.Print Err.Number & " " & Err.Description
On Error GoTo 0
Debug.Print "now fatal"
Error 9
Debug.Print "not reached"
