' The example of the specification, section 4.
Class Timer1
    Public Event Tick(ByVal count As Long, ByRef cancel As Boolean)
    Public Sub Run(ByVal times As Long)
        Dim i As Long, cancel As Boolean
        For i = 1 To times
            RaiseEvent Tick(i, cancel)
            If cancel Then Exit For
        Next
    End Sub
End Class

Dim WithEvents t As Timer1

Sub t_Tick(ByVal count As Long, ByRef cancel As Boolean)
    Debug.Print "tick " & count
    If count = 3 Then cancel = True
End Sub

Set t = New Timer1
t.Run 10
