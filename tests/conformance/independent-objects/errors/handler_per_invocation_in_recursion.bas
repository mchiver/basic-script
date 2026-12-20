Function Depth(ByVal n As Long) As String
    On Error GoTo H
    If n = 0 Then Err.Raise 5
    Depth = n & Depth(n - 1)
    Exit Function
H:
    Depth = "x"
End Function
Debug.Print Depth(3)
Debug.Print Err.Number
