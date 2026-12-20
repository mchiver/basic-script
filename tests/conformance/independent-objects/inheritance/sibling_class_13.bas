Class Animal
End Class
Class Dog
    Inherits Animal
End Class
Class Cat
    Inherits Animal
End Class
Dim a As Animal, d As Dog
Set a = New Cat
Debug.Print "cat is an animal"
Set d = a
Debug.Print "not reached"
