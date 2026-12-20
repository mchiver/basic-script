Class Vault
    Protected Function Level() As Long
        Level = 3
    End Function
    Public Function Shown() As Long
        Shown = Level() + 1
    End Function
End Class
Dim v As Object
Set v = New Vault
Debug.Print v.Shown()
Debug.Print v.Level()
