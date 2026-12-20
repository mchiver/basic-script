Class Animal
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New()
        Debug.Print "too early"
        MyBase.New "dog"
    End Sub
End Class
Debug.Print "never printed"
