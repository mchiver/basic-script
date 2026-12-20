Class Animal
    Public Property Get Title() As String
        Title = "animal"
    End Property
End Class
Class Dog
    Inherits Animal
    Public Overrides Property Get Title() As String
        Title = "dog"
    End Property
End Class
Debug.Print "never printed"
