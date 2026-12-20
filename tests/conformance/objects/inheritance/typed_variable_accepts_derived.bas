Class Vehicle
    Public Wheels As Long
End Class
Class Car
    Inherits Vehicle
    Public Sub New()
        Wheels = 4
    End Sub
End Class
Class Boat
End Class

Sub Show(ByVal v As Vehicle)
    Debug.Print TypeName(v) & " with " & v.Wheels & " wheels"
End Sub

Dim v As Vehicle, x
Set v = New Car
Show v
Show New Vehicle
Set x = New Boat
On Error Resume Next
Show x
Debug.Print Err.Number
Set v = x
Debug.Print Err.Number; TypeName(v)
