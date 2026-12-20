Interface ISpeaker
    Function Speak() As String
End Interface
Dim s As ISpeaker
Debug.Print "start"
Debug.Print s.Speak()
