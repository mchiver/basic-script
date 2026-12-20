Sub Work(ByVal arm As Boolean)
    Dim z As Long
    If arm Then On Error Resume Next
    z = 1 \ z
    Debug.Print "survived " & arm
End Sub
Work True
Work False
Debug.Print "not reached"
