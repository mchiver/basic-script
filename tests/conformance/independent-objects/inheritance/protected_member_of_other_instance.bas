Class Animal
    Protected weight As Long
    Public Sub New(ByVal w As Long)
        weight = w
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Sub New(ByVal w As Long)
        MyBase.New w
    End Sub
    Public Function Heavier(ByVal other As Dog) As Boolean
        Heavier = weight > other.weight
    End Function
End Class
Dim a As Dog, b As Dog
Set a = New Dog(30)
Set b = New Dog(12)
Debug.Print a.Heavier(b)
Debug.Print b.Heavier(a)
