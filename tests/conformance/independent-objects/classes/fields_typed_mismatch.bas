Class Box
    Public Qty As Long
End Class
Dim b As Box
Set b = New Box
b.Qty = "12"
Debug.Print b.Qty + 1
b.Qty = "many"
Debug.Print "not reached"
