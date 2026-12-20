Class Animal
    Protected energy As Long
    Protected Sub Tire()
        energy = energy - 1
    End Sub
    Protected Function Doubled() As Long
        Doubled = energy * 2
    End Function
    Public Function Report() As Long
        Report = energy
    End Function
End Class
Class Dog
    Inherits Animal
    Public Sub Play()
        energy = 10
        Tire
        Me.Tire
        Debug.Print "doubled " & Doubled() & " " & Me.Doubled()
    End Sub
End Class
Class Puppy
    Inherits Dog
    Public Sub Nap()
        energy = energy + 100
    End Sub
End Class
Dim p As Puppy
Set p = New Puppy
p.Play
p.Nap
Debug.Print p.Report()
