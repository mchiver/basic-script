Class A1
    Public Ready As Boolean
    Private Sub Class_Initialize()
        Ready = True
        Debug.Print "A init"
    End Sub
End Class
Class B1
    Inherits A1
    Public Sub New()
        Debug.Print "B new, ready " & Ready
    End Sub
End Class
Dim b As B1
Set b = New B1
