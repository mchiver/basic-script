Interface IClickable
    Event Click(ByVal n As Long)
    Sub Press()
End Interface
Class Button
    Implements IClickable
    Public Event Click(ByVal n As Long)
    Public Sub Press()
        RaiseEvent Click(1)
    End Sub
End Class
Class Link
    Implements IClickable
    Public Event Click(ByVal n As Long)
    Public Sub Press()
        RaiseEvent Click(2)
    End Sub
End Class
Dim WithEvents c As IClickable
Sub c_Click(ByVal n As Long)
    Debug.Print TypeName(c) & " click " & n
End Sub
Set c = New Button
c.Press
Set c = New Link
c.Press
