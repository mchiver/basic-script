Class Control1
    Public Event Changed(ByVal what As String)
    Public Sub Touch()
        RaiseEvent Changed("base touch")
    End Sub
End Class
Class TextBox1
    Inherits Control1
    Public Sub Type1(ByVal s As String)
        RaiseEvent Changed("typed " & s)
    End Sub
End Class
Dim WithEvents box As TextBox1
Dim WithEvents ctl As Control1
Sub box_Changed(ByVal what As String)
    Debug.Print "box: " & what
End Sub
Sub ctl_Changed(ByVal what As String)
    Debug.Print "ctl: " & what
End Sub
Set box = New TextBox1
Set ctl = box
box.Type1 "hi"
box.Touch
