On Error Resume Next
Dim z As Long
z = 1 \ z
Debug.Print "survived " & Err.Number
On Error GoTo 0
Debug.Print "cleared " & Err.Number
z = 1 \ z
Debug.Print "not reached"
