Class Sample
    Public n As Long
    Public s As String
    Public b As Boolean
    Public d As Double
    Public v
    Public o As Object
End Class
Dim x As Sample
Set x = New Sample
Debug.Print x.n
Debug.Print "[" & x.s & "]"
Debug.Print x.b
Debug.Print x.d
Debug.Print IsEmpty(x.v)
Debug.Print x.o Is Nothing
