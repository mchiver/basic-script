Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class
Class Dog
    Inherits Animal
    Public Overrides Sub Sound()
    End Sub
End Class
Debug.Print "never printed"
