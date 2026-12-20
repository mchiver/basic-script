Sub Main()
    Dim i, depth, log, data As New Collection
    On Error GoTo Trap
    data.Add "only"
    For i = 1 To 3
        If i > 1 Then
            With data
                Select Case i
                    Case 2
                        log = log & .Item(5)
                        log = log & "[2 done]"
                    Case 3
                        Do While depth < 2
                            depth = depth + 1
                            log = log & .Item("k" & depth)
                            log = log & "[depth " & depth & "]"
                        Loop
                End Select
            End With
        End If
    Next
    Debug.Print log
    Exit Sub
Trap:
    log = log & "<" & Err.Number & ">"
    If depth = 1 Then data.Add "added", "k1" : Resume
    Resume Next
End Sub
Main
