Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Public Function Title() As String
        Title = "dog"
    End Function
End Class
Debug.Print "never printed"
