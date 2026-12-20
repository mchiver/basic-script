Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
End Class
Class Puppy
    Inherits Dog
End Class
Sub Greet(ByVal a As Animal)
    Debug.Print "hi " & a.Title & " the " & TypeName(a)
End Sub
Dim a As Animal, d As Dog
Set d = New Puppy
d.Title = "Bit"
Set a = d
Debug.Print a Is d
Greet a
Greet d
Greet New Dog
Dim zoo(1) As Animal
Set zoo(0) = d
Set zoo(1) = New Animal
Debug.Print TypeName(zoo(0)) & " " & TypeName(zoo(1))
