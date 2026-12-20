Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class
Class Dog
    Inherits Animal
    Public Function Sound() As String
        Sound = "woof"
    End Function
End Class
Debug.Print "never printed"
