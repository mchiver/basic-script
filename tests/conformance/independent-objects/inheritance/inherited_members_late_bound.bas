Class Animal
    Public Title As String
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Sound() As String
        Sound = "woof"
    End Function
    Public Sub Fetch()
        Debug.Print Title & " fetches"
    End Sub
End Class
Dim o As Object
Set o = New Dog
o.Title = "Rex"
Debug.Print o.Sound()
o.Fetch
Dim v
Set v = o
Debug.Print v.Title
