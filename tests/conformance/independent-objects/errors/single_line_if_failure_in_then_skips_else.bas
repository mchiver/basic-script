On Error Resume Next
Dim z As Long
If z = 0 Then z = 1 \ z : Debug.Print "then continues" Else Debug.Print "else must not run"
Debug.Print "after " & Err.Number
Err.Clear
If z = 1 Then Debug.Print "then must not run" Else z = 1 \ z : Debug.Print "else continues"
Debug.Print "after " & Err.Number
