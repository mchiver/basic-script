On Error GoTo H
Dim z As Long
z = 1 \ z
Debug.Print "not reached"
H:
Debug.Print "handling " & Err.Number
z = CLng("x")
Debug.Print "not reached"
