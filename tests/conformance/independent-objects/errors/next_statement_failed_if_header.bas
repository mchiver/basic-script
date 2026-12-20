On Error Resume Next
Dim z As Long
If 1 \ z = 1 Then
    Debug.Print "then part runs"
Else
    Debug.Print "else part"
End If
Debug.Print "after " & Err.Number
