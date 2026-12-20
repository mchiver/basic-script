Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Public Sub Bark()
        Debug.Print "woof"
    End Sub
End Class
Dim a As Animal
Set a = New Dog
Debug.Print "never printed"
a.Bark
