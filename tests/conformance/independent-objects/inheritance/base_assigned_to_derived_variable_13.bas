Class Animal
End Class
Class Dog
    Inherits Animal
End Class
Dim a As Animal, d As Dog
Set a = New Dog
Set d = a
Debug.Print "dog through animal ok"
Set a = New Animal
Set d = a
Debug.Print "not reached"
