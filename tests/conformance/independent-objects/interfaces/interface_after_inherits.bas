Interface ITagged
    Function Tag() As String
End Interface
Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Implements ITagged
    Public Function Tag() As String
        Tag = "dog:" & Title
    End Function
End Class
Dim t As ITagged, d As Dog
Set d = New Dog
d.Title = "Rex"
Set t = d
Debug.Print t.Tag()
