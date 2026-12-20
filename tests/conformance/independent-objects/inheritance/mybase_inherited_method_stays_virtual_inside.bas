Class A1
    Public Overridable Function Label() As String
        Label = "a"
    End Function
    Public Function Show1() As String
        Show1 = "[" & Label() & "]"
    End Function
End Class
Class B1
    Inherits A1
    Public Overrides Function Label() As String
        Label = "b"
    End Function
    Public Function Both() As String
        Both = MyBase.Show1() & MyBase.Label()
    End Function
End Class
Dim b As B1
Set b = New B1
Debug.Print b.Both()
