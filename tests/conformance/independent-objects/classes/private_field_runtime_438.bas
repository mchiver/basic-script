Class Vault
    Private secret As Long
    Public Open1 As Long
End Class
Dim v As Object
Set v = New Vault
v.Open1 = 3
Debug.Print v.Open1
Debug.Print v.secret
Debug.Print "not reached"
