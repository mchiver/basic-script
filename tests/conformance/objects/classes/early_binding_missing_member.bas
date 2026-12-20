Class Animal
    Public Name As String
End Class
Class Dog
    Inherits Animal
    Public Function Bark() As String
        Bark = "woof"
    End Function
End Class

Dim a As Animal
Set a = New Dog
Debug.Print a.Bark()
