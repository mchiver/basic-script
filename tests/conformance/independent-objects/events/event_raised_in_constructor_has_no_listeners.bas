Class Lamp
    Public Event Switched(ByVal isOn As Boolean)
    Public Sub New()
        RaiseEvent Switched(True)
        Debug.Print "lamp made"
    End Sub
    Public Sub Off()
        RaiseEvent Switched(False)
    End Sub
End Class
Dim WithEvents lamp1 As Lamp
Sub lamp1_Switched(ByVal isOn As Boolean)
    Debug.Print "switched " & isOn
End Sub
Set lamp1 = New Lamp
lamp1.Off
