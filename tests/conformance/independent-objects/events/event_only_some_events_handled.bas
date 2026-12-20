Class Door
    Public Event Opened()
    Public Event Closed()
    Public Sub Cycle()
        RaiseEvent Opened
        RaiseEvent Closed
    End Sub
End Class
Dim WithEvents d As Door
Sub d_Closed()
    Debug.Print "closed"
End Sub
Set d = New Door
d.Cycle
