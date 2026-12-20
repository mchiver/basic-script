Class A1
    Public Sub New()
        Debug.Print "A new sees " & Kind()
    End Sub
    Public Overridable Function Kind() As String
        Kind = "A"
    End Function
End Class
Class B1
    Inherits A1
    Private tag As String
    Private Sub Class_Initialize()
        tag = "init"
    End Sub
    Public Sub New()
        tag = "ctor"
        Debug.Print "B new sees " & Kind()
    End Sub
    Public Overrides Function Kind() As String
        Kind = "B/" & tag
    End Function
End Class
Dim b As B1
Set b = New B1
