Class Bell
    Public Event Ring()
End Class
Class Hall
    Private WithEvents bell As Bell
    Private Sub bell_Ring(ByVal extra As Long)
    End Sub
End Class
Debug.Print "never printed"
