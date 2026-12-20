Class Vault
    Private secret As String
    Public Sub Store(ByVal s As String)
        secret = s
    End Sub
End Class

Dim v As New Vault
v.Store "gold"
Debug.Print v.secret
