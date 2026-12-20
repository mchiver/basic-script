Class Bag
End Class
Sub Work()
    Dim v, n As Long, b As New Bag
    On Error GoTo H
    For Each v In b
        n = n + 1
        Debug.Print "body " & n
    Next
    Debug.Print "after " & n & " err " & Err.Number
    Exit Sub
H:
    Debug.Print "handler " & Err.Number
    Resume Next
End Sub
Work
