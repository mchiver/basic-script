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
Class Robot
    Implements ISpeaker
    Public Function Speak() As String
        Speak = "beep"
    End Function
End Class
Dim s As ISpeaker, d As Dog
Set s = New Dog
Set d = s
d.Tricks = 3
Debug.Print d.Speak() & " " & d.Tricks & " " & (d Is s)
Set s = New Robot
Set d = s
Debug.Print "not reached"
