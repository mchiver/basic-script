Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
    Public Overridable Function Speak() As String
        Speak = "woof"
    End Function
End Class
Class Puppy
    Inherits Dog
    Public Overrides Function Speak() As String
        Speak = "yip"
    End Function
End Class
Dim s As ISpeaker
Set s = New Puppy
Debug.Print s.Speak()
Set s = New Dog
Debug.Print s.Speak()
