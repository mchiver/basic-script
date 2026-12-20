Class Pet
End Class
Dim c As New Collection, v
c.Add New Pet
Set v = c(1)
Debug.Print TypeName(v)
v = c(1)
Debug.Print "not reached"
