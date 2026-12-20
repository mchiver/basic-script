On Error Resume Next
Dim z As Long
If z = 1 Then
    Debug.Print "if part"
ElseIf 1 \ z = 1 Then
    Debug.Print "elseif part runs"
Else
    Debug.Print "else part"
End If
Debug.Print "after " & Err.Number
