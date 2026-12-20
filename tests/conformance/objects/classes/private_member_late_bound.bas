Class Vault
    Private secret As String
    Public Sub Store(ByVal s As String)
        secret = s
    End Sub
End Class

Dim v As Object
Set v = New Vault
v.Store "gold"
Debug.Print "stored"
Debug.Print v.secret
