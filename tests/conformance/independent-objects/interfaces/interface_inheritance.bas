Interface INamed
    Property Get Title() As String
End Interface
Interface IPet
    Inherits INamed
    Function Sound() As String
End Interface
Class Cat
    Implements IPet
    Public Property Get Title() As String
        Title = "Tom"
    End Property
    Public Function Sound() As String
        Sound = "meow"
    End Function
End Class
Dim p As IPet, n As INamed
Set p = New Cat
Debug.Print p.Title & " says " & p.Sound()
Set n = p
Debug.Print n.Title
Set n = New Cat
Debug.Print n.Title
If TypeOf n Is INamed Then Debug.Print "named"
If TypeOf n Is IPet Then Debug.Print "pet"
