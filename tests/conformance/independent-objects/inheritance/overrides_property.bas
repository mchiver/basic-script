Class Item1
    Private mTitle As String
    Public Overridable Property Get Title() As String
        Title = mTitle
    End Property
    Public Overridable Property Let Title(ByVal v As String)
        mTitle = v
    End Property
    Public Function Card() As String
        Card = "<" & Title & ">"
    End Function
End Class
Class LoudItem
    Inherits Item1
    Public Overrides Property Get Title() As String
        Title = UCase(MyBase.Title)
    End Property
End Class
Dim i As Item1
Set i = New LoudItem
i.Title = "quiet"
Debug.Print i.Title
Debug.Print i.Card()
Set i = New Item1
i.Title = "quiet"
Debug.Print i.Card()
