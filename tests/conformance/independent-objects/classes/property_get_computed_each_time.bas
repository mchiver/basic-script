Class Ticker
    Private n As Long
    Public Property Get NextValue() As Long
        n = n + 1
        NextValue = n
    End Property
End Class
Dim t As Ticker
Set t = New Ticker
Debug.Print t.NextValue
Debug.Print t.NextValue
Debug.Print t.NextValue + t.NextValue
