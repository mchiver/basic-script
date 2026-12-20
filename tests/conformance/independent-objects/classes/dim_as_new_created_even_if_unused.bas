Class Noisy
    Private Sub Class_Initialize()
        Debug.Print "noisy made"
    End Sub
End Class
Sub Work()
    Dim n As New Noisy
    Debug.Print "work done"
End Sub
Work
Debug.Print "end"
