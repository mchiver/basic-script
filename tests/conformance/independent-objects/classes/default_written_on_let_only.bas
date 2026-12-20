Class Shelf
    Private slots(3) As String
    Public Property Get Item(ByVal i As Long) As String
        Item = slots(i)
    End Property
    Public Default Property Let Item(ByVal i As Long, ByVal v As String)
        slots(i) = v
    End Property
End Class
Dim s As New Shelf
s(1) = "cup"
s(2) = s(1) & "s"
Debug.Print s(1) & " " & s.Item(2)
