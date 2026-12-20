Debug.Print "never printed"
Class Animal
    Public Sub Speak()
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Shadows Sub Speak()
    End Sub
End Class
