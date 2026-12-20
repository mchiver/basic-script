Class Parser1
    Public Function FirstDigit(ByVal s As String) As String
        Dim i As Long
        i = 1
NextChar:
        If i > Len(s) Then GoTo NotFound
        If Mid(s, i, 1) Like "#" Then
            FirstDigit = Mid(s, i, 1)
            Exit Function
        End If
        i = i + 1
        GoTo NextChar
NotFound:
        FirstDigit = "none"
    End Function
End Class
Dim p As New Parser1
Debug.Print p.FirstDigit("ab7c9")
Debug.Print p.FirstDigit("abc")
