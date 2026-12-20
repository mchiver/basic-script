Sub Show1(ByVal n As Long)
    On Error Resume Next
    Err.Raise n
    Debug.Print Err.Number & ": " & Err.Description
End Sub
Show1 5
Show1 6
Show1 9
Show1 11
Show1 13
Show1 20
Show1 35
Show1 94
Show1 424
Show1 438
Show1 449
Show1 457
Show1 12345
