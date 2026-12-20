On Error Resume Next
Dim z As Long
Select Case 1 \ z
    Case 5
        Debug.Print "first case runs"
        Debug.Print "all of it"
    Case 0
        Debug.Print "second case"
    Case Else
        Debug.Print "case else"
End Select
Debug.Print "after " & Err.Number
