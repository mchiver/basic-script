Class Base
    Protected count As Long
    Protected Sub Bump()
        count = count + 1
    End Sub
    Public Function Total() As Long
        Total = count
    End Function
End Class
Class Derived
    Inherits Base
    Public Sub Work(ByVal times As Long)
        Dim i As Long
        For i = 1 To times
            Bump
        Next
        count = count * 10
    End Sub
    Public Function Peek(ByVal other As Base) As Long
        Peek = other.count
    End Function
End Class

Dim d As New Derived, e As New Derived
d.Work 3
e.Work 1
Debug.Print d.Total(); e.Total(); d.Peek(e)
