Class Task
    Public Overridable Sub Run1()
        Debug.Print "base run"
    End Sub
    Public Sub Start()
        Debug.Print "starting"
        Run1
    End Sub
End Class
Class PrintTask
    Inherits Task
    Public Overrides Sub Run1()
        Debug.Print "printing"
    End Sub
End Class
Dim t As Task
Set t = New PrintTask
t.Start
t.Run1
Set t = New Task
t.Start
