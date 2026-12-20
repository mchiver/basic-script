Class A1
    Public Overridable Sub Hello()
        Debug.Print "hello from A"
    End Sub
End Class
Class B1
    Inherits A1
    Public Overrides Sub Hello()
        Debug.Print "hello from B"
    End Sub
End Class
Class C1
    Inherits B1
    Public Overrides Sub Hello()
        Debug.Print "hello from C"
        MyBase.Hello
    End Sub
End Class
Dim a As A1
Set a = New C1
a.Hello
Set a = New B1
a.Hello
