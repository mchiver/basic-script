Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
    Public Tricks As Long
    Public Function Speak() As String
        Speak = "woof"
    End Function
End Class
Sub Ask(ByVal s As ISpeaker)
    Debug.Print s.Speak() & s.Tricks
End Sub
Debug.Print "never printed"
