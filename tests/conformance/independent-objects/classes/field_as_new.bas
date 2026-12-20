Class Part
    Public Weight As Long
    Public Sub New()
        Debug.Print "part made"
    End Sub
End Class
Class Machine
    Public Gear As New Part
    Private Sub Class_Initialize()
        Debug.Print "machine init, gear missing: " & (Gear Is Nothing)
    End Sub
End Class
Dim m1 As Machine, m2 As Machine
Debug.Print "start"
Set m1 = New Machine
Set m2 = New Machine
m1.Gear.Weight = 5
Debug.Print m1.Gear.Weight & " " & m2.Gear.Weight
Debug.Print m1.Gear Is m2.Gear
