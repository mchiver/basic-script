Class Button
    Public Event Click()
    Public Sub Press()
        RaiseEvent Click
    End Sub
End Class
Class Panel
    Public WithEvents First As Button
    Dim WithEvents second1 As Button
    Public Sub New()
        Set second1 = New Button
    End Sub
    Public Sub PressSecond()
        second1.Press
    End Sub
    Private Sub First_Click()
        Debug.Print "first clicked"
    End Sub
    Private Sub second1_Click()
        Debug.Print "second clicked"
    End Sub
End Class
Dim p As Panel
Set p = New Panel
Set p.First = New Button
p.First.Press
p.PressSecond
