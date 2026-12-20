Class Widget
    Private Sub Class_Initialize()
        Debug.Print "never printed"
    End Sub
    Private Sub Class_Terminate()
        Debug.Print "never printed"
    End Sub
End Class
Dim w As Widget
Set w = New Widget
