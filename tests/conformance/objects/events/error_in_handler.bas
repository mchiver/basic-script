Class Source
    Public Event Ping(ByVal n As Long)
    Public Sub Send(ByVal n As Long)
        RaiseEvent Ping(n)
        Debug.Print "sent " & n
    End Sub
    Public Sub SendSafely(ByVal n As Long)
        On Error GoTo Failed
        RaiseEvent Ping(n)
        Debug.Print "sent " & n
        Exit Sub
Failed:
        Debug.Print "a listener failed: " & Err.Description
    End Sub
End Class

Dim WithEvents a As Source, WithEvents b As Source
Sub a_Ping(ByVal n As Long)
    If n < 0 Then Err.Raise 5, , "negative ping"
    Debug.Print "a got " & n
End Sub
Sub b_Ping(ByVal n As Long)
    Debug.Print "b got " & n
End Sub

Set a = New Source
Set b = a
a.Send 1
a.SendSafely -1
On Error Resume Next
a.Send -2
Debug.Print "Err " & Err.Number
