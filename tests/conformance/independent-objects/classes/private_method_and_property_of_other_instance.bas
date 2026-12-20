Class Node1
    Private tag As String
    Public Sub New(ByVal t As String)
        tag = t
    End Sub
    Private Function Secret() As String
        Secret = "<" & tag & ">"
    End Function
    Private Property Get Code() As Long
        Code = Len(tag)
    End Property
    Public Function Reveal(ByVal other As Node1) As String
        Reveal = other.Secret() & other.Code
    End Function
    Public Sub Rename(ByVal other As Node1, ByVal t As String)
        other.tag = t
    End Sub
End Class
Dim a As New Node1("a"), b As New Node1("bee")
Debug.Print a.Reveal(b)
a.Rename b, "zz"
Debug.Print b.Reveal(b) & a.Reveal(a)
