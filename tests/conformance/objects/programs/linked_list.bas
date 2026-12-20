' A linked list with a Default member, used through typed and untyped variables.
Class Node
    Public Value
    Public NextNode As Node
End Class

Class List
    Private head As Node, tail As Node
    Private size As Long

    Public Sub Append(ByVal v)
        Dim n As New Node
        n.Value = v
        If head Is Nothing Then Set head = n Else Set tail.NextNode = n
        Set tail = n
        size = size + 1
    End Sub
    Public Property Get Count() As Long
        Count = size
    End Property
    Public Default Property Get Item(ByVal index As Long)
        Item = NodeAt(index).Value
    End Property
    Public Property Let Item(ByVal index As Long, ByVal v)
        NodeAt(index).Value = v
    End Property
    Private Function NodeAt(ByVal index As Long) As Node
        Dim i As Long
        If index < 1 Or index > size Then Err.Raise 9, "List"
        Set NodeAt = head
        For i = 2 To index
            Set NodeAt = NodeAt.NextNode
        Next
    End Function
    Public Function Reversed() As List
        Dim n As Node, stack As New Collection, i As Long
        Set Reversed = New List
        Set n = head
        Do Until n Is Nothing
            stack.Add n.Value
            Set n = n.NextNode
        Loop
        For i = stack.Count To 1 Step -1
            Reversed.Append stack(i)
        Next
    End Function
    Public Function Text() As String
        Dim n As Node
        Set n = head
        Do Until n Is Nothing
            Text = Text & n.Value & IIf(n.NextNode Is Nothing, "", ", ")
            Set n = n.NextNode
        Loop
    End Function
End Class

Dim l As New List, r, i
For i = 1 To 5
    l.Append i * i
Next
l(2) = "four"
Debug.Print l.Count; l(1); l(2); l(5)
Debug.Print l.Text()
Set r = l.Reversed()
Debug.Print r.Text(); " | "; r(1); r.Count
On Error Resume Next
Debug.Print l(6)
Debug.Print Err.Number; Err.Source; " "; Err.Description
