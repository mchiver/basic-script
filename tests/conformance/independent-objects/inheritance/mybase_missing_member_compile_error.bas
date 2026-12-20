Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Public Function Sound() As String
        Sound = MyBase.Sound()
    End Function
End Class
Debug.Print "never printed"
