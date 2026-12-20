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
    Public Function Speak() As String
        Speak = ""
    End Function
End Class
Dim s As ISpeaker, o As Object
Set s = New Dog
Debug.Print s.Speak()
Set o = New Stone
Set s = o
Debug.Print "not reached"
