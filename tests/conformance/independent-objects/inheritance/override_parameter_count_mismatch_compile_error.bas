Class Animal
    Public Overridable Sub Feed(ByVal what As String)
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Overrides Sub Feed(ByVal what As String, ByVal amount As Long)
    End Sub
End Class
Debug.Print "never printed"
