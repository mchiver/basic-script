Class Bell
    Public Name As String
    Public Event Rang()
    Public Sub Ring()
        RaiseEvent Rang
    End Sub
End Class

Dim WithEvents first As Bell, WithEvents second As Bell
Sub first_Rang()
    Debug.Print "first hears " & first.Name
End Sub
Sub second_Rang()
    Debug.Print "second hears " & second.Name
End Sub

Dim a As New Bell, b As New Bell
a.Name = "a" : b.Name = "b"
a.Ring
Debug.Print "--- second, then first, listen to a"
Set second = a : Set first = a
a.Ring
Debug.Print "--- first moves to b"
Set first = b
a.Ring : b.Ring
Debug.Print "--- second stops listening"
Set second = Nothing
a.Ring : b.Ring
