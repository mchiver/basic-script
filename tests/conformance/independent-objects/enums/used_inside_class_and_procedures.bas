Enum Status
    Idle
    Busy = 5
    Done1
End Enum
Class Job
    Public State As Status
    Public Sub Start()
        State = Busy
    End Sub
    Public Sub Finish()
        State = Status.Done1
    End Sub
    Public Function IsDone() As Boolean
        IsDone = (State = Done1)
    End Function
End Class
Dim j As New Job
Debug.Print j.State & " " & j.IsDone()
j.Start
Debug.Print j.State & " " & j.IsDone()
j.Finish
Debug.Print j.State & " " & j.IsDone()
