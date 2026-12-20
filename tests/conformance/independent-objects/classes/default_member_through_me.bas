Class List1
    Private items As New Collection
    Public Default Property Get Item(ByVal i As Long)
        Item = items(i)
    End Property
    Public Sub Add(ByVal v)
        items.Add v
    End Sub
    Public Function First()
        First = Me(1)
    End Function
    Public Function Last1()
        Last1 = Item(items.Count)
    End Function
End Class
Dim l As New List1
l.Add "x"
l.Add "y"
l.Add "z"
Debug.Print l.First() & l.Last1() & l(2)
