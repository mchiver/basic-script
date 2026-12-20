On Error Resume Next
Err.Raise 5
Debug.Print Err.Number
On Error Resume Next
Debug.Print Err.Number
Err.Raise 6
On Error GoTo 0
Debug.Print Err.Number
On Error Resume Next
Err.Raise 7
On Error GoTo Handler
Debug.Print Err.Number
Handler:
Debug.Print "end"
