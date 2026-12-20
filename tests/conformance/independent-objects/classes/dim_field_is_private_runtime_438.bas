Class Vault
    Dim hidden As Long
    Public Function Peek() As Long
        hidden = hidden + 1
        Peek = hidden
    End Function
End Class
Dim v As Object
Set v = New Vault
Debug.Print v.Peek()
Debug.Print v.hidden
