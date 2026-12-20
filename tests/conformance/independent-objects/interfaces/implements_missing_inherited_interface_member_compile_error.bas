Interface INamed
    Property Get Title() As String
End Interface
Interface IPet
    Inherits INamed
    Function Sound() As String
End Interface
Class Cat
    Implements IPet
    Public Function Sound() As String
        Sound = "meow"
    End Function
End Class
Debug.Print "never printed"
