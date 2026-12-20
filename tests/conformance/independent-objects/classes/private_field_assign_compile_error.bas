Class Vault
    Private secret As Long
End Class
Dim v As Vault
Set v = New Vault
Debug.Print "never printed"
v.secret = 1
