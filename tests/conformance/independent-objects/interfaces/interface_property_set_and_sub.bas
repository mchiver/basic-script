Interface IHolder
    Property Get Content() As Object
    Property Set Content(ByVal value As Object)
    Sub Clear1()
End Interface
Class Box
    Implements IHolder
    Private mContent As Object
    Public Property Get Content() As Object
        Set Content = mContent
    End Property
    Public Property Set Content(ByVal value As Object)
        Set mContent = value
    End Property
    Public Sub Clear1()
        Set mContent = Nothing
    End Sub
End Class
Dim h As IHolder, c As New Collection
Set h = New Box
Debug.Print h.Content Is Nothing
Set h.Content = c
Debug.Print h.Content Is c
h.Clear1
Debug.Print h.Content Is Nothing
