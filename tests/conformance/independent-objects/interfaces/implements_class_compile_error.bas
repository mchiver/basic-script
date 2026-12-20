Class Animal
    Public Function Speak() As String
        Speak = "..."
    End Function
End Class
Class Dog
    Implements Animal
    Public Function Speak() As String
        Speak = "woof"
    End Function
End Class
Debug.Print "never printed"
