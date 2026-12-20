Class Pet
    Public Title As String
End Class
Function Describe(Optional ByVal p As Pet, Optional ByVal other As Object = Nothing) As String
    If p Is Nothing Then
        Describe = "no pet"
    Else
        Describe = p.Title
    End If
    If Not other Is Nothing Then Describe = Describe & " and " & TypeName(other)
End Function
Dim x As New Pet
x.Title = "Rex"
Debug.Print Describe()
Debug.Print Describe(x)
Debug.Print Describe(x, New Collection)
Debug.Print Describe(, x)
