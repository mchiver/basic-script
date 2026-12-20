Class Bell
    Public Event Ring(ByVal n As Long)
    Public Sub PressTwice()
        On Error GoTo H
        RaiseEvent Ring(1)
        RaiseEvent Ring(2)
        Debug.Print "pressed twice"
        Exit Sub
H:
        Debug.Print "listener failed with " & Err.Number
        Resume Next
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring(ByVal n As Long)
    Debug.Print "ring " & n
    If n = 1 Then Err.Raise 9
End Sub
Set b = New Bell
b.PressTwice
