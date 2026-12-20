Class Bell
    Public Title As String
    Public Event Ring(ByVal who As String)
    Public Sub Press()
        RaiseEvent Ring(Title)
    End Sub
End Class
Class Listener
    Private WithEvents bell As Bell
    Public Heard As String
    Public Sub Attach(ByVal b As Bell)
        Set bell = b
    End Sub
    Private Sub bell_Ring(ByVal who As String)
        Heard = Heard & who
    End Sub
End Class
Dim b1 As New Bell, b2 As New Bell
Dim l1 As New Listener, l2 As New Listener
b1.Title = "1"
b2.Title = "2"
l1.Attach b1
l2.Attach b2
b1.Press
b1.Press
b2.Press
Debug.Print "[" & l1.Heard & "] [" & l2.Heard & "]"
l1.Attach b2
b1.Press
b2.Press
Debug.Print "[" & l1.Heard & "] [" & l2.Heard & "]"
