Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Private sound As String
    Public Function Speak() As String
        sound = "woof"
        Speak = Title & ": " & sound
    End Function
End Class
Class Cat
    Inherits Animal
    Private sound As Long
    Public Function Speak() As String
        sound = sound + 1
        Speak = Title & ": meow " & sound
    End Function
End Class
Dim d As New Dog, c As New Cat
d.Title = "Rex"
c.Title = "Tom"
Debug.Print d.Speak()
Debug.Print c.Speak()
Debug.Print c.Speak()
