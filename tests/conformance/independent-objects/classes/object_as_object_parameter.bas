Class Duck
    Public Function Sound() As String
        Sound = "quack"
    End Function
End Class
Class Robot
    Public Function Sound() As String
        Sound = "beep"
    End Function
End Class
Sub Speak(ByVal thing As Object)
    Debug.Print TypeName(thing) & " says " & thing.Sound()
End Sub
Speak New Duck
Speak New Robot
Dim v
Set v = New Duck
Speak v
