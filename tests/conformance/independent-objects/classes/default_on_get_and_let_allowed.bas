Class Pair
    Private vals(1) As Long
    Public Default Property Get Item(ByVal i As Long) As Long
        Item = vals(i)
    End Property
    Public Default Property Let Item(ByVal i As Long, ByVal v As Long)
        vals(i) = v
    End Property
End Class
Dim p As Pair
Set p = New Pair
p(0) = 4
p(1) = p(0) * 2
Debug.Print p(0) & " " & p(1)
