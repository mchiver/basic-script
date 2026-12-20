Class Box
    Public Qty As Integer
    Public Label As String
    Public Price As Currency
    Public Flag As Boolean
End Class
Dim b As Box
Set b = New Box
b.Qty = 2.5
Debug.Print b.Qty
b.Qty = 3.5
Debug.Print b.Qty
b.Label = 12
Debug.Print b.Label & "!"
Debug.Print TypeName(b.Label)
b.Price = 1.23456
Debug.Print b.Price
b.Flag = 7
Debug.Print b.Flag
