Dim made As Long
Class Probe
    Public Id As Long
    Public Sub New()
        made = made + 1
        Id = made
    End Sub
End Class
Sub Work()
    Debug.Print "enter " & made
    Dim p As New Probe
    Debug.Print "have " & p.Id
End Sub
Work
Work
Debug.Print made
