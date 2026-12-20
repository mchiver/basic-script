Class Vault
    Private secret As Long
    Public Sub Fill()
        secret = 42
    End Sub
End Class
Dim v As Vault
Set v = New Vault
v.Fill
Debug.Print "never printed"
Debug.Print v.secret
