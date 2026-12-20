Class Animal
    Public Overridable Property Get Title() As String
        Title = "animal"
    End Property
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Title() As String
        Title = "dog"
    End Function
End Class
Debug.Print "never printed"
