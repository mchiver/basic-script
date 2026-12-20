Sub Check(ByVal n As Long)
    If n > 10 Then Err.Raise 1234, "Check", "too big"
    Debug.Print "ok " & n
End Sub
Check 5
Check 50
Debug.Print "not reached"
