Class Control1
    Public Event Changed()
End Class
Class TextBox1
    Inherits Control1
    Public Sub Type1()
        RaiseEvent Change
    End Sub
End Class
Debug.Print "never printed"
