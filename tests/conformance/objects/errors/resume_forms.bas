Function Divide(ByVal a, ByVal b)
    On Error GoTo Fix
    Divide = a / b
    Exit Function
Fix:
    Debug.Print "fixing " & Err.Description
    b = 1
    Resume
End Function

Sub Skip()
    Dim i, seen
    On Error GoTo Note
    For i = -1 To 1
        seen = seen & " " & 6 \ i
    Next
    Debug.Print "seen:" & seen
    Exit Sub
Note:
    seen = seen & " (error " & Err.Number & ")"
    Resume Next
End Sub

Sub Leave()
    Dim i
    On Error GoTo Out
    For i = 3 To 0 Step -1
        Debug.Print 12 \ i
    Next
    Debug.Print "not reached"
    Exit Sub
Out:
    Resume Finish
Finish:
    Debug.Print "finished with Err " & Err.Number
End Sub

Debug.Print Divide(10, 0)
Skip
Leave
