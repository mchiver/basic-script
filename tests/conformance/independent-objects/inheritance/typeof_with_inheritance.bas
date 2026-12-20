Class Animal
End Class
Class Dog
    Inherits Animal
End Class
Class Puppy
    Inherits Dog
End Class
Class Cat
    Inherits Animal
End Class
Sub Check(ByVal o As Object)
    Dim s As String
    s = TypeName(o) & ":"
    If TypeOf o Is Animal Then s = s & " Animal"
    If TypeOf o Is Dog Then s = s & " Dog"
    If TypeOf o Is Puppy Then s = s & " Puppy"
    If TypeOf o Is Cat Then s = s & " Cat"
    Debug.Print s
End Sub
Check New Animal
Check New Dog
Check New Puppy
Check New Cat
