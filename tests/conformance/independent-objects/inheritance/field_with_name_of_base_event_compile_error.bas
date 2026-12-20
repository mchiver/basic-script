Class Control1
    Public Event Changed()
End Class
Class TextBox1
    Inherits Control1
    Public Changed As Boolean
End Class
Debug.Print "never printed"
