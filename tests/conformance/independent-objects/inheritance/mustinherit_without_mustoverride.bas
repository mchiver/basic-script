MustInherit Class Template
    Public Function Hello() As String
        Hello = "hello from " & TypeName(Me)
    End Function
End Class
Class Concrete
    Inherits Template
End Class
Dim t As Template
Set t = New Concrete
Debug.Print t.Hello()
