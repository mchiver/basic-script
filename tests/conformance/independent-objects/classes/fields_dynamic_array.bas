Class Names
    Private items() As String
    Private used As Long
    Public Sub Append(ByVal s As String)
        ReDim Preserve items(used)
        items(used) = s
        used = used + 1
    End Sub
    Public Function Joined() As String
        Joined = Join(items, "+")
    End Function
    Public Function Size() As Long
        Size = used
    End Function
End Class
Dim n As Names
Set n = New Names
n.Append "a"
n.Append "b"
n.Append "c"
Debug.Print n.Size() & ": " & n.Joined()
