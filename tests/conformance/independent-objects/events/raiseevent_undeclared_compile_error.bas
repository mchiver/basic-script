Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent Rung
    End Sub
End Class
Debug.Print "never printed"
