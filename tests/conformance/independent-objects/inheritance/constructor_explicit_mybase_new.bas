Class Animal
    Public Title As String
    Public Sub New(ByVal t As String)
        Debug.Print "Animal.New " & t
        Title = t
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Tricks As Long
    Public Sub New(ByVal t As String, ByVal n As Long)
        MyBase.New UCase(t)
        Debug.Print "Dog.New " & n
        Tricks = n
    End Sub
End Class
Dim d As Dog
Set d = New Dog("rex", 3)
Debug.Print d.Title & " " & d.Tricks
