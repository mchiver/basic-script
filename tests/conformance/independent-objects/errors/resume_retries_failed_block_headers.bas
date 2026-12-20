Sub Work()
    Dim z As Long, i As Long, n As Long
    On Error GoTo Fix
    If 10 \ z = 5 Then
        Debug.Print "if: then"
    Else
        Debug.Print "if: else"
    End If
    z = 0
    Select Case 10 \ z
        Case 5
            Debug.Print "select: five"
        Case Else
            Debug.Print "select: else"
    End Select
    z = 0
    For i = 1 To 4 \ z
        n = n + 1
    Next
    Debug.Print "for: " & n & " passes, i=" & i
    z = 0
    n = 0
    Do While 10 \ z > n
        n = n + 1
    Loop
    Debug.Print "do: " & n
    z = 0
    If 10 \ z = 5 Then Debug.Print "single: then" Else Debug.Print "single: else"
    Exit Sub
Fix:
    Debug.Print "fixing"
    z = 2
    Resume
End Sub
Work
