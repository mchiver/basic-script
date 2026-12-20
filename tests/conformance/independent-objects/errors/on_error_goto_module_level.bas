On Error GoTo Oops
Dim z As Long
Debug.Print "start"
z = 1 \ z
Debug.Print "not reached"
GoTo Finish
Oops:
Debug.Print "caught " & Err.Number
Finish:
Debug.Print "end"
