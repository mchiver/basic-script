Class Animal
    Public Legs As Long
    Public Sub New()
        Debug.Print "Animal.New"
        Legs = 4
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New()
        Debug.Print "Dog.New sees " & Legs
    End Sub
End Class
Class Bird
    Inherits Animal
End Class
Dim d As Dog, b As Bird
Set d = New Dog
Set b = New Bird
Debug.Print b.Legs
