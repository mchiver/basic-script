Class News
    Public Event Published(ByVal headline As String)
    Public Sub Publish(ByVal headline As String)
        RaiseEvent Published(headline)
    End Sub
End Class
Class Reader
    Private WithEvents feed As News
    Private mTitle As String
    Public Sub New(ByVal title As String)
        mTitle = title
    End Sub
    Public Sub Subscribe(ByVal n As News)
        Set feed = n
    End Sub
    Public Sub Unsubscribe()
        Set feed = Nothing
    End Sub
    Private Sub feed_Published(ByVal headline As String)
        Debug.Print mTitle & " reads " & headline
    End Sub
End Class
Dim n As News, r1 As Reader, r2 As Reader
Set n = New News
Set r1 = New Reader("Ann")
Set r2 = New Reader("Bob")
r2.Subscribe n
r1.Subscribe n
n.Publish "first"
r2.Unsubscribe
n.Publish "second"
