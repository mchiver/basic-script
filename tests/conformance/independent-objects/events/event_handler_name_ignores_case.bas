Class Bell
    Public Event Ring()
    Public Sub Press()
        RaiseEvent RING
    End Sub
End Class
Dim WithEvents DoorBell As Bell
Sub DOORBELL_ring()
    Debug.Print "ding"
End Sub
Set doorbell = New Bell
doorBell.Press
