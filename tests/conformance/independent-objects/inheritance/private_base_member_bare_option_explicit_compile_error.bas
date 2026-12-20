Option Explicit
Class Animal
    Private secret As Long
End Class
Class Dog
    Inherits Animal
    Public Function Peek() As Long
        Peek = secret
    End Function
End Class
Debug.Print "never printed"
