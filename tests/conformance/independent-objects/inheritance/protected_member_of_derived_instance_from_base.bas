Class Animal
    Protected weight As Long
    Public Function Heavier(ByVal other As Animal) As Boolean
        Heavier = weight > other.weight
    End Function
    Public Function HeavierThanDog(ByVal d As Dog) As Boolean
        HeavierThanDog = weight > d.weight
    End Function
End Class
Class Dog
    Inherits Animal
    Public Sub New(ByVal w As Long)
        weight = w
    End Sub
End Class
Dim a As New Dog(30), b As New Dog(12)
Debug.Print a.Heavier(b) & " " & b.Heavier(a) & " " & a.HeavierThanDog(b)
