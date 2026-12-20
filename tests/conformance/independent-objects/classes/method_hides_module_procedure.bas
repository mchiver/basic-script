Sub Hello()
    Debug.Print "module hello"
End Sub
Class Greeter
    Public Sub Hello()
        Debug.Print "class hello"
    End Sub
    Public Sub Both()
        Hello
        Me.Hello
    End Sub
End Class
Dim g As Greeter
Set g = New Greeter
Hello
g.Hello
g.Both
