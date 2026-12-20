Class Shelf
    Private slots(1 To 5) As String
    Public Default Property Get Item(ByVal index As Long) As String
        Item = slots(index)
    End Property
    Public Property Let Item(ByVal index As Long, ByVal value As String)
        slots(index) = value
    End Property
End Class
Dim v
Set v = New Shelf
v(2) = "cup"
Debug.Print v(2)
Debug.Print v.Item(2) & "s"
