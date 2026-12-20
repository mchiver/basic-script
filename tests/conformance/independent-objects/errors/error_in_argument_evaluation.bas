Sub Show2(ByVal a, ByVal b)
    Debug.Print "show " & a & " " & b
End Sub
On Error Resume Next
Dim z As Long
Show2 1, 2
Show2 1, 5 \ z
Debug.Print "after " & Err.Number
