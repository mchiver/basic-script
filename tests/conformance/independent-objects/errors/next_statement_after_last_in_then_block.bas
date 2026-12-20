On Error Resume Next
Dim z As Long
If z = 0 Then
    Debug.Print "then"
    z = 1 \ z
Else
    Debug.Print "else must not run"
End If
Debug.Print "after if"
Select Case z
    Case 0
        Debug.Print "case 0"
        z = 1 \ z
    Case Else
        Debug.Print "case else must not run"
End Select
Debug.Print "after select"
