Class Thing
    Public Size As Long
End Class
Sub Show1(ByVal t As Object)
    Debug.Print t.Size
    Debug.Print t.Weight
End Sub
Dim x As New Thing
Show1 x
