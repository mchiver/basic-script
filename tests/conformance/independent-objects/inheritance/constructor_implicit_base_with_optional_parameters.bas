Class Animal
    Public Title As String
    Public Sub New(Optional ByVal t As String = "nameless")
        Title = t
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New()
        Title = Title & " dog"
    End Sub
End Class
Class Cat
    Inherits Animal
    Public Sub New()
        MyBase.New "Tom"
        Title = Title & " cat"
    End Sub
End Class
Dim d As Dog, c As Cat
Set d = New Dog
Set c = New Cat
Debug.Print d.Title
Debug.Print c.Title
