Class Pet
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Dim c As New Collection, p As Pet, x
c.Add New Pet("Rex"), "rex"
c.Add New Pet("Tom"), "tom"
Debug.Print c(1).Title
Debug.Print c("tom").Title
Set p = c("rex")
p.Title = "Rex II"
Debug.Print c.Item(1).Title
Debug.Print c(1) Is p
For Each x In c
    Debug.Print TypeName(x) & " " & x.Title
Next
