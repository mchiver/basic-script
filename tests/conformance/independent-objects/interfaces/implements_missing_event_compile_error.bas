Interface IButton
    Event Click()
    Sub Press()
End Interface
Class Button
    Implements IButton
    Public Sub Press()
    End Sub
End Class
Debug.Print "never printed"
