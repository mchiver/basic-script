Class Shelf
    Private slots(1 To 5) As String
    Public Default Property Get Item(ByVal index As Long) As String
        Item = slots(index)
    End Property
    Public Property Let Item(ByVal index As Long, ByVal value As String)
        slots(index) = value
    End Property
End Class
Dim s As Shelf
Set s = New Shelf
s(1) = "book"
s.Item(2) = "lamp"
s(3) = s(1) & "+" & s(2)
Debug.Print s(1)
Debug.Print s(2)
Debug.Print s.Item(3)
Debug.Print "[" & s(4) & "]"
