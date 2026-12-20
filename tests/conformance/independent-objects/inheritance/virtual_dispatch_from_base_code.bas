Class Animal
    Public Overridable Function Sound() As String
        Sound = "..."
    End Function
    Public Function Twice() As String
        Twice = Sound() & " " & Me.Sound()
    End Function
    Public Sub Announce()
        Debug.Print TypeName(Me) & ": " & Twice()
    End Sub
End Class
Class Dog
    Inherits Animal
    Public Overrides Function Sound() As String
        Sound = "woof"
    End Function
End Class
Dim a As Animal, d As Dog
Set a = New Animal
Set d = New Dog
a.Announce
d.Announce
Set a = d
a.Announce
