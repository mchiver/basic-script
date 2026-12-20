Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
    Public Function Speak() As String
        Speak = "woof"
    End Function
End Class
Class Stone
End Class
Sub Ask(ByVal s As ISpeaker)
    Debug.Print s.Speak()
End Sub
Dim v
Set v = New Dog
Ask v
Set v = New Stone
Ask v
Debug.Print "not reached"
