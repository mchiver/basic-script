Sub Check(ByVal n As Long)
    If n > 0 Then
        Select Case n
            Case 1
                Debug.Print "one"
            Case Else
                GoTo Big
        End Select
        Debug.Print "after select"
    End If
    Exit Sub
Big:
    Debug.Print "big " & n
End Sub
Check 1
Check 9
Check 0
