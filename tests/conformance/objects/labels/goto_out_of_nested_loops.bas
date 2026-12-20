Dim i, j, found
For i = 1 To 9
    For j = 1 To 9
        If i * j = 42 Then
            found = i & "x" & j
            GoTo Done
        End If
    Next
Next
found = "nothing"
Done:
Debug.Print found
