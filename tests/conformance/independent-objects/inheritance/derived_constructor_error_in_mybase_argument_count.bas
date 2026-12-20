Class Animal
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New()
        MyBase.New "a", "b"
    End Sub
End Class
Debug.Print "start"
Dim d As Object
Set d = New Dog
Debug.Print "not reached"
