Class Bag
    Public Items As New Collection
End Class
Dim b As New Bag, v
b.Items.Add 1
For Each v In b.Items
    Debug.Print v
Next
For Each v In b
    Debug.Print v
Next
