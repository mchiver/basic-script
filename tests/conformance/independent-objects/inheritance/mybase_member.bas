Class Shape
    Public Title As String
    Public Overridable Function Describe() As String
        Describe = "shape " & Title
    End Function
End Class
Class Circle
    Inherits Shape
    Public Overrides Function Describe() As String
        Describe = MyBase.Describe() & "!"
    End Function
End Class
Dim c As Circle
Set c = New Circle
c.Title = "c1"
Debug.Print c.Describe()
