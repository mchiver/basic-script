Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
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
Sub Ask(ByVal s As ISpeaker)
    Debug.Print TypeName(s) & ": " & s.Speak()
End Sub
Dim list(1) As ISpeaker, i As Long
Set list(0) = New Dog
Set list(1) = New Robot
For i = 0 To 1
    Ask list(i)
Next
Dim one As ISpeaker
Debug.Print one Is Nothing
Set one = list(1)
Debug.Print one Is list(1)
