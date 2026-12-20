On Error Resume Next
Dim z As Long
If 1 \ z = 1 Then Debug.Print "then runs" Else Debug.Print "else runs"
Debug.Print "next line " & Err.Number
Err.Clear
If z = 0 Then z = 1 \ z : Debug.Print "rest of the line runs"
Debug.Print "next line " & Err.Number
