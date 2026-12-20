Class Lamp
    Public Watts As Long
    Public Event Switched(ByVal isOn As Boolean)
    Public Sub Toggle(ByVal isOn As Boolean)
        RaiseEvent Switched(isOn)
    End Sub
End Class
Dim WithEvents lamp1 As Lamp
Sub lamp1_Switched(ByVal isOn As Boolean)
    Debug.Print "lamp " & lamp1.Watts & "W on: " & isOn
End Sub
Debug.Print lamp1 Is Nothing
Set lamp1 = New Lamp
lamp1.Watts = 60
lamp1.Toggle True
Dim other As Lamp
Set other = lamp1
other.Watts = 40
other.Toggle False
