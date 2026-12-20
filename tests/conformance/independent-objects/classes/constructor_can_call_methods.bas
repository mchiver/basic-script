Class Basket
    Private total As Long
    Public Sub New(ByVal a As Long, ByVal b As Long)
        Put1 a
        Me.Put1 b
    End Sub
    Public Sub Put1(ByVal n As Long)
        total = total + n
    End Sub
    Public Property Get Sum() As Long
        Sum = total
    End Property
End Class
Dim b As Basket
Set b = New Basket(2, 40)
Debug.Print b.Sum
