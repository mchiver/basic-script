Interface ISpeaker
    Function Speak() As String
End Interface
Interface IMover
    Sub Move1()
End Interface
Class Dog
    Implements ISpeaker
    Public Function Speak() As String
        Speak = "woof"
    End Function
End Class
Class Puppy
    Inherits Dog
End Class
Class Car
    Implements IMover
    Public Sub Move1()
    End Sub
End Class
Sub Check(ByVal o As Object)
    Dim s As String
    s = TypeName(o) & ":"
    If TypeOf o Is ISpeaker Then s = s & " speaker"
    If TypeOf o Is IMover Then s = s & " mover"
    If TypeOf o Is Dog Then s = s & " dog"
    Debug.Print s
End Sub
Check New Dog
Check New Puppy
Check New Car
Check New Collection
