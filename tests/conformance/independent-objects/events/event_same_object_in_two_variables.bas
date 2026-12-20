Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Ring
    End Sub
End Class
Dim WithEvents x As Bell
Dim WithEvents y As Bell
Sub x_Ring()
    Debug.Print "x"
End Sub
Sub y_Ring()
    Debug.Print "y"
End Sub
Set x = New Bell
Set y = x
Debug.Print x Is y
y.Press
