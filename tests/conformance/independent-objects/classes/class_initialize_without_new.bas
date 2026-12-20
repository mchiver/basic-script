Class Widget
    Public Size As Long
    Private Sub Class_Initialize()
        Size = 11
        Debug.Print "initialised"
    End Sub
End Class
Dim a As Widget, b As Widget
Set a = New Widget
Set b = New Widget()
Debug.Print a.Size + b.Size
