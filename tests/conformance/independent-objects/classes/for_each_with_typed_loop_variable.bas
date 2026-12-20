Class Pet
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Dim pets As New Collection, p As Pet, o As Object, s As String
pets.Add New Pet("Rex")
pets.Add New Pet("Tom")
For Each p In pets
    s = s & p.Title & " "
Next
Debug.Print Trim(s)
For Each o In pets
    Debug.Print TypeName(o) & " " & o.Title
Next
Dim kennel(1) As Pet
Set kennel(0) = pets(2)
Set kennel(1) = pets(1)
For Each p In kennel
    Debug.Print p.Title
Next
