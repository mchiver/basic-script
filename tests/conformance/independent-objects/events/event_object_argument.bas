Class Item1
    Public Title As String
End Class
Class Shop
    Public Event Sold(ByVal what As Item1, ByVal seller As Object)
    Public Sub Sell(ByVal title As String)
        Dim i As New Item1
        i.Title = title
        RaiseEvent Sold(i, Me)
    End Sub
End Class
Dim WithEvents s As Shop
Sub s_Sold(ByVal what As Item1, ByVal seller As Object)
    Debug.Print "sold " & what.Title & " by " & TypeName(seller) & " " & (seller Is s)
End Sub
Set s = New Shop
s.Sell "lamp"
