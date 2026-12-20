Dim r As Rocket
Set r = New Rocket("Saturn")
Debug.Print r.Describe()
Launch r
Sub Launch(ByVal x As Rocket)
    Debug.Print "launch " & x.Title
End Sub
Class Rocket
    Public Title As String
    Public Sub New(ByVal t As String)
        Title = t
    End Sub
    Public Function Describe() As String
        Describe = "rocket " & Title & Helper()
    End Function
    Private Function Helper() As String
        Helper = "!"
    End Function
End Class
