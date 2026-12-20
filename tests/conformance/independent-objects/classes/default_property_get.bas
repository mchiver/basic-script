Class Squares
    Public Default Property Get Item(ByVal index As Long) As Long
        Item = index * index
    End Property
End Class
Dim s As Squares
Set s = New Squares
Debug.Print s(3)
Debug.Print s.Item(4)
Debug.Print s(2) + s(5)
