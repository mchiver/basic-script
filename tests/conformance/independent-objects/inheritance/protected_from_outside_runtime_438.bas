Class Animal
    Protected energy As Long
End Class
Class Dog
    Inherits Animal
    Public Sub Rest()
        energy = energy + 1
        Debug.Print "rested " & energy
    End Sub
End Class
Dim d As Object
Set d = New Dog
d.Rest
Debug.Print d.energy
