Class Invoice
End Class
Class creditNote
End Class
Dim a As Invoice, v, o As Object
Set a = New Invoice
Set v = New creditNote
Set o = a
Debug.Print TypeName(a)
Debug.Print TypeName(v)
Debug.Print TypeName(o)
Debug.Print TypeName(New Invoice)
Set o = Nothing
Debug.Print TypeName(o)
