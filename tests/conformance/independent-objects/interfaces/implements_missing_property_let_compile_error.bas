Interface INamed
    Property Get Title() As String
    Property Let Title(ByVal value As String)
End Interface
Class Tag
    Implements INamed
    Public Property Get Title() As String
        Title = "tag"
    End Property
End Class
Debug.Print "never printed"
