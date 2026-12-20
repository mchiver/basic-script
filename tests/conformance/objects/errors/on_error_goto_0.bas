On Error Resume Next
Debug.Print 1 \ 0
Debug.Print "skipped, Err " & Err.Number
On Error GoTo 0
Debug.Print "Err " & Err.Number
Debug.Print 1 \ 0
Debug.Print "not reached"
