Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Inherits ISpeaker
    Public Function Speak() As String
        Speak = "woof"
    End Function
End Class
Debug.Print "never printed"
