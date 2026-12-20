Class Animal
    Public Title As String
    Public Legs As Long
    Public Sub Walk()
        Debug.Print Title & " walks on " & Legs & " legs"
    End Sub
    Public Function Kind() As String
        Kind = "animal"
    End Function
End Class
Class Dog
    Inherits Animal
    Public Tricks As Long
    Public Sub Bark()
        Debug.Print Title & " barks, knows " & Tricks & " tricks, is an " & Kind()
    End Sub
End Class
Dim d As Dog
Set d = New Dog
d.Title = "Rex"
d.Legs = 4
d.Tricks = 2
d.Walk
d.Bark
Debug.Print d.Kind()
