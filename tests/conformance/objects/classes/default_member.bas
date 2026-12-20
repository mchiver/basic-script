Class Matrix
    Private data(0 To 2, 0 To 2) As Double
    Public Default Property Get Item(ByVal r As Long, ByVal c As Long) As Double
        Item = data(r, c)
    End Property
    Public Property Let Item(ByVal r As Long, ByVal c As Long, ByVal value As Double)
        data(r, c) = value
    End Property
    Public Function Trace() As Double
        Dim i As Long
        For i = 0 To 2
            Trace = Trace + Me(i, i)
        Next
    End Function
End Class

Dim m As New Matrix, v, i As Long
For i = 0 To 2
    m(i, i) = i + 1
Next
m(0, 2) = 0.5
Set v = m
Debug.Print m(1, 1); m.Item(2, 2); v(0, 2); m.Trace()
v(0, 0) = 10
Debug.Print m.Trace()
