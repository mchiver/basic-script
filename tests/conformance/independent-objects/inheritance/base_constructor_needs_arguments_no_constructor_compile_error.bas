Class Animal
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Tricks As Long
End Class
Debug.Print "never printed"
