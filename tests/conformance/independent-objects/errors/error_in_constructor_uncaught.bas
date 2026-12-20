Class Fragile
    Public Sub New()
        Debug.Print "constructing"
        Err.Raise 700
    End Sub
End Class
Dim f As Fragile
Set f = New Fragile
Debug.Print "not reached"
