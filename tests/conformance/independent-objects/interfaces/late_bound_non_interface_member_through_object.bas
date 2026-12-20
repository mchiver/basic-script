Interface ISpeaker
    Function Speak() As String
End Interface
Class Dog
    Implements ISpeaker
    Public Tricks As Long
    Public Function Speak() As String
        Speak = "woof"
    End Function
    Public Sub Fetch()
        Debug.Print "fetching"
    End Sub
End Class
Dim s As ISpeaker, o As Object
Set s = New Dog
Set o = s
o.Tricks = 3
o.Fetch
Debug.Print o.Tricks & " " & o.Speak()
Debug.Print o Is s
