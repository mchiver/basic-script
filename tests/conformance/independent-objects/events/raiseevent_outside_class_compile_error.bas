Class Bell
    Public Event Ring()
End Class
Sub Work()
    RaiseEvent Ring
End Sub
Debug.Print "never printed"
