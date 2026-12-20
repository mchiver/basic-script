Class Animal
    Public Name As String
End Class
Class Dog
    Inherits Animal
    Public Function Bark() As String
        Bark = "woof"
    End Function
End Class

Dim a As Animal, o As Object, v
Set a = New Dog
Set o = a
Set v = a
Debug.Print o.Bark(); v.Bark(); TypeName(a)
Set o = New Animal
On Error Resume Next
Debug.Print o.Bark()
Debug.Print Err.Number
