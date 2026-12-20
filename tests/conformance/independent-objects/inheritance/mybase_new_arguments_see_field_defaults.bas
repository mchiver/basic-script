Class A1
    Public Seen As Long
    Public Sub New(ByVal n As Long)
        Seen = n
    End Sub
End Class
Class B1
    Inherits A1
    Public Start As Long
    Private Sub Class_Initialize()
        Debug.Print "B init"
        Start = 7
    End Sub
    Public Sub New()
        MyBase.New Start + 1
        Debug.Print "B new, start " & Start
    End Sub
End Class
Dim b As New B1
Debug.Print b.Seen
