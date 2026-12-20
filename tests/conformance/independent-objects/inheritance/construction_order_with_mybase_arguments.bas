Function Note(ByVal s As String) As String
    Debug.Print "evaluating argument " & s
    Note = s
End Function
Class A1
    Public Tag As String
    Private Sub Class_Initialize()
        Debug.Print "A init"
    End Sub
    Public Sub New(ByVal t As String)
        Debug.Print "A new " & t
        Tag = t
    End Sub
End Class
Class B1
    Inherits A1
    Private Sub Class_Initialize()
        Debug.Print "B init"
    End Sub
    Public Sub New(ByVal t As String)
        MyBase.New Note(t & "-b")
        Debug.Print "B new " & t
    End Sub
End Class
Class C1
    Inherits B1
    Private Sub Class_Initialize()
        Debug.Print "C init"
    End Sub
    Public Sub New()
        MyBase.New Note("c")
        Debug.Print "C new"
    End Sub
End Class
Dim c As C1
Set c = New C1
Debug.Print c.Tag
