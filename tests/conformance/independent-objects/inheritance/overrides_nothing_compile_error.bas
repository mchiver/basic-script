Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Noise() As String
        Noise = "woof"
    End Function
End Class
Debug.Print "never printed"
