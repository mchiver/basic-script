Class Animal
    Protected energy As Long
End Class
Class Dog
    Inherits Animal
    Public Sub Rest()
        energy = energy + 1
    End Sub
End Class
Dim d As Dog
Set d = New Dog
d.Rest
Debug.Print "never printed"
Debug.Print d.energy
