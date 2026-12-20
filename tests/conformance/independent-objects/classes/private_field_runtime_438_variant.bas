Class Vault
    Private secret As Long
End Class
Dim v
Set v = New Vault
Debug.Print "before"
v.secret = 5
Debug.Print "not reached"
