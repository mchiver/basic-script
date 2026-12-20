Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
    Public Function Speak() As String
        Speak = "woof"
    End Function
    Public Sub Fetch()
    End Sub
End Class
Dim s As ISpeaker
Set s = New Dog
Debug.Print "never printed"
s.Fetch
