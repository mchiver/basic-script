Class Box
    Public Qty As Integer
End Class
Dim b As Box
Set b = New Box
b.Qty = 32767
Debug.Print b.Qty
b.Qty = 40000
Debug.Print "not reached"
