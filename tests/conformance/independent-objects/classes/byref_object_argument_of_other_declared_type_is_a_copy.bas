Class Animal
End Class
Class Dog
    Inherits Animal
End Class
Class Cat
    Inherits Animal
End Class
Sub Replace1(ByRef a As Animal)
    Set a = New Cat
End Sub
Dim d As Dog, a As Animal, o As Object
Set d = New Dog
Replace1 d
Debug.Print TypeName(d)
Set a = New Dog
Replace1 a
Debug.Print TypeName(a)
Set o = New Dog
Replace1 o
Debug.Print TypeName(o)
