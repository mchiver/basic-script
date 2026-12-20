Interface ISpeaker
    Function Speak() As String
    Property Get Volume() As Long
End Interface
Class Animal
    Public Function Speak() As String
        Speak = "generic noise"
    End Function
End Class
Class Dog
    Inherits Animal
    Implements ISpeaker
    Public Property Get Volume() As Long
        Volume = 8
    End Property
End Class
Dim s As ISpeaker
Set s = New Dog
Debug.Print s.Speak() & " at " & s.Volume
