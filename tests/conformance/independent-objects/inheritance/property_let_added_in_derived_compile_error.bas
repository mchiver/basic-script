Class Animal
    Private mTitle As String
    Public Property Get Title() As String
        Title = mTitle
    End Property
End Class
Class Dog
    Inherits Animal
    Public Property Let Title(ByVal v As String)
    End Property
End Class
Debug.Print "never printed"
