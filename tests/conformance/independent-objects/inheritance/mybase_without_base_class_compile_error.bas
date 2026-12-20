Class Lonely
    Public Function Hello() As String
        Hello = MyBase.Hello()
    End Function
End Class
Debug.Print "never printed"
