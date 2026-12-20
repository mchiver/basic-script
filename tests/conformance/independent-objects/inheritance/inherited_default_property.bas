Class Table1
    Private cells(3) As String
    Public Default Property Get Item(ByVal i As Long) As String
        Item = cells(i)
    End Property
    Public Property Let Item(ByVal i As Long, ByVal v As String)
        cells(i) = v
    End Property
End Class
Class NamedTable
    Inherits Table1
    Public Title As String
End Class
Dim t As NamedTable
Set t = New NamedTable
t(1) = "one"
t(2) = "two"
Debug.Print t(1) & t(2) & t.Item(1)
