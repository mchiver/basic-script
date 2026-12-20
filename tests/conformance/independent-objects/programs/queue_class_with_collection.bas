Class Queue1
    Private items As New Collection
    Public Event Emptied()
    Public Sub Enqueue(ByVal v)
        items.Add v
    End Sub
    Public Function Dequeue()
        If items.Count = 0 Then Err.Raise 5, "Queue1", "queue is empty"
        Dequeue = items(1)
        items.Remove 1
        If items.Count = 0 Then RaiseEvent Emptied
    End Function
    Public Property Get Length() As Long
        Length = items.Count
    End Property
    Public Default Property Get Peek(ByVal position As Long)
        Peek = items(position)
    End Property
End Class

Dim WithEvents q As Queue1
Dim emptiedCount As Long
Sub q_Emptied()
    emptiedCount = emptiedCount + 1
    Debug.Print "(queue emptied)"
End Sub

Set q = New Queue1
q.Enqueue "a"
q.Enqueue "b"
q.Enqueue "c"
Debug.Print q.Length & " " & q(1) & q(2) & q(3)
Dim taken
Do While q.Length > 0
    taken = q.Dequeue()
    Debug.Print "took " & taken
Loop
q.Enqueue "d"
taken = q.Dequeue()
Debug.Print "took " & taken
Debug.Print emptiedCount
On Error GoTo Oops
taken = q.Dequeue()
Debug.Print "not reached"
Oops:
Debug.Print Err.Source & ": " & Err.Description
