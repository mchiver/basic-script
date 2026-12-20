Class Relay
    Public Title As String
    Public Event Signal(ByVal depth As Long)
    Public Sub Send(ByVal depth As Long)
        Debug.Print Title & " sends " & depth
        RaiseEvent Signal(depth)
        Debug.Print Title & " done " & depth
    End Sub
End Class
Dim WithEvents first As Relay
Dim WithEvents second1 As Relay
Sub first_Signal(ByVal depth As Long)
    second1.Send depth + 1
End Sub
Sub second1_Signal(ByVal depth As Long)
    Debug.Print "end of chain at " & depth
End Sub
Set first = New Relay
first.Title = "first"
Set second1 = New Relay
second1.Title = "second"
first.Send 1
