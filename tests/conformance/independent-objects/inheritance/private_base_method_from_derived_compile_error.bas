Class Animal
    Private Sub Hidden()
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub Try1()
        Me.Hidden
    End Sub
End Class
Debug.Print "never printed"
