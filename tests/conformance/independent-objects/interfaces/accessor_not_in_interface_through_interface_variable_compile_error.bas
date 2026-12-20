Interface INamed
    Property Get Title() As String
End Interface
Class Tag
    Implements INamed
    Private mT As String
    Public Property Get Title() As String
        Title = mT
    End Property
    Public Property Let Title(ByVal v As String)
        mT = v
    End Property
End Class
Dim n As INamed
Set n = New Tag
Debug.Print "never printed"
n.Title = "x"
