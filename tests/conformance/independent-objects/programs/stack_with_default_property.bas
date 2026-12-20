Class Stack1
    Private items() As Variant
    Private used As Long
    Public Sub Push(ByVal v)
        ReDim Preserve items(used)
        items(used) = v
        used = used + 1
    End Sub
    Public Function Pop()
        If used = 0 Then Err.Raise vbObjectError + 1, "Stack1", "stack is empty"
        used = used - 1
        Pop = items(used)
    End Function
    Public Property Get Count() As Long
        Count = used
    End Property
    Public Default Property Get Item(ByVal depth As Long)
        If depth < 1 Or depth > used Then Err.Raise 9
        Item = items(used - depth)
    End Property
    Public Property Let Item(ByVal depth As Long, ByVal v)
        If depth < 1 Or depth > used Then Err.Raise 9
        items(used - depth) = v
    End Property
End Class

Dim s As New Stack1, i As Long
For i = 1 To 4
    s.Push i * 10
Next
Debug.Print s.Count & " items, top " & s(1) & ", bottom " & s(s.Count)
s(1) = "top!"
s(4) = s(4) + 1
Debug.Print s.Pop() & " " & s.Pop() & " " & s.Pop() & " " & s.Pop()
On Error Resume Next
Debug.Print s.Pop()
Debug.Print Err.Number - vbObjectError & " " & Err.Source & ": " & Err.Description
Err.Clear
Debug.Print s(1)
Debug.Print Err.Number
