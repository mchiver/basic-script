Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
    Public Function Speak() As String
        ' A bare call inside the base runs the most derived override.
        Speak = TypeName(Me) & " says " & Sound()
    End Function
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Sound() As String
        Sound = "woof"
    End Function
End Class
Class Puppy
    Inherits Dog
    Public Overrides Function Sound() As String
        Sound = "yip (" & MyBase.Sound() & " when grown)"
    End Function
End Class

Dim pets As New Collection, p As Animal
pets.Add New Animal : pets.Add New Dog : pets.Add New Puppy
For Each p In pets
    Debug.Print p.Speak()
Next
