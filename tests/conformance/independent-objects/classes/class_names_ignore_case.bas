Class Invoice
    Public Total As Long
End Class
Dim a As INVOICE
Set a = New invoice
a.TOTAL = 4
Debug.Print a.total
Debug.Print TypeName(a)
If TypeOf a Is iNvOiCe Then Debug.Print "is invoice"
