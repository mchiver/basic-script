Class Emitter
    Public Event Ping(ByVal n As Long)
    Public Sub Fire()
        Dim n As Long
        n = 1
        RaiseEvent Ping(n)
        Debug.Print "after raise " & n
    End Sub
End Class
Dim WithEvents e As Emitter
Sub e_Ping(ByVal n As Long)
    n = n + 100
    Debug.Print "handler " & n
End Sub
Set e = New Emitter
e.Fire
