Class Animal
    Public Title As String
End Class
Class Dog
    Inherits Animal
    Public Sub Bark()
        Debug.Print Title & " says woof"
    End Sub
End Class
Function MakeLate() As Object
    Dim d As New Dog
    d.Title = "Rex"
    Set MakeLate = d
End Function
Function MakeEarly() As Animal
    Set MakeEarly = MakeLate()
End Function
MakeLate().Bark
Dim o As Object, v
Set o = MakeEarly()
o.Bark
Set v = MakeEarly()
v.Bark
Debug.Print MakeEarly().Title
