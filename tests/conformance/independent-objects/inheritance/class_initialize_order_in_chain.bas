Class A1
    Private Sub Class_Initialize()
        Debug.Print "A init"
    End Sub
    Public Sub New()
        Debug.Print "A new"
    End Sub
End Class
Class B1
    Inherits A1
    Private Sub Class_Initialize()
        Debug.Print "B init"
    End Sub
    Public Sub New()
        Debug.Print "B new"
    End Sub
End Class
Class C1
    Inherits B1
    Private Sub Class_Initialize()
        Debug.Print "C init"
    End Sub
    Public Sub New(ByVal tag As String)
        MyBase.New
        Debug.Print "C new " & tag
    End Sub
End Class
Dim c As C1
Debug.Print "start"
Set c = New C1("t")
Debug.Print "done"
