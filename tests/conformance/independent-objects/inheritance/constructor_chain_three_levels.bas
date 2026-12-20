Class A1
    Public Trail As String
    Public Sub New(ByVal s As String)
        Trail = Trail & "A(" & s & ")"
    End Sub
End Class
Class B1
    Inherits A1
    Public Sub New(ByVal s As String)
        MyBase.New s & "1"
        Trail = Trail & "B(" & s & ")"
    End Sub
End Class
Class C1
    Inherits B1
    Public Sub New()
        MyBase.New "x"
        Trail = Trail & "C"
    End Sub
End Class
Dim c As C1
Set c = New C1
Debug.Print c.Trail
Dim b As B1
Set b = New B1("y")
Debug.Print b.Trail
