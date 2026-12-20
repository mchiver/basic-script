Class Node
    Public Value As Variant
    Public NextNode As Node
End Class
Class LinkedList
    Private head As Node
    Private tail As Node
    Private n As Long
    Public Sub Append(ByVal v)
        Dim nd As New Node
        nd.Value = v
        If head Is Nothing Then
            Set head = nd
        Else
            Set tail.NextNode = nd
        End If
        Set tail = nd
        n = n + 1
    End Sub
    Public Property Get Count() As Long
        Count = n
    End Property
    Public Sub Reverse()
        Dim prev As Node, cur As Node, nxt As Node
        Set cur = head
        Set tail = head
        Do While Not cur Is Nothing
            Set nxt = cur.NextNode
            Set cur.NextNode = prev
            Set prev = cur
            Set cur = nxt
        Loop
        Set head = prev
    End Sub
    Public Function ToText() As String
        Dim cur As Node
        Set cur = head
        Do Until cur Is Nothing
            If ToText <> "" Then ToText = ToText & " -> "
            ToText = ToText & cur.Value
            Set cur = cur.NextNode
        Loop
    End Function
    Public Function Find(ByVal v) As Node
        Dim cur As Node
        Set cur = head
        Do Until cur Is Nothing
            If cur.Value = v Then
                Set Find = cur
                Exit Function
            End If
            Set cur = cur.NextNode
        Loop
    End Function
End Class
Dim list As New LinkedList, i As Long
Debug.Print "[" & list.ToText() & "] " & list.Count
For i = 1 To 4
    list.Append i
Next
Debug.Print list.ToText()
list.Reverse
Debug.Print list.ToText()
Debug.Print list.Find(3).NextNode.Value
Debug.Print list.Find(9) Is Nothing
Debug.Print list.Find(1).NextNode Is Nothing
list.Append 5
Debug.Print list.ToText() & " (" & list.Count & ")"
