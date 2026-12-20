Interface IShape
    Sub Draw(ByVal target)
End Interface
Class Square
    Implements IShape
    Public Sub Draw()
    End Sub
End Class
Debug.Print "never printed"
