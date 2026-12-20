Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Sound() As String
        Sound = "woof"
    End Function
End Class
Class Fish
    Inherits Animal
End Class
Dim a As Animal
Set a = New Animal
Debug.Print a.Sound()
Set a = New Dog
Debug.Print a.Sound()
Set a = New Fish
Debug.Print a.Sound()
Dim d As Dog
Set d = New Dog
Debug.Print d.Sound()
