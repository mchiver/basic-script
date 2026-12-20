Function Build(ByVal n As Long) As Collection
    Dim c As New Collection, i As Long
    For i = 1 To n
        c.Add i * i
    Next
    Set Build = c
End Function
Function SumOf(ByVal c As Collection) As Long
    Dim x
    For Each x In c
        SumOf = SumOf + x
    Next
End Function
Sub AddTo(c As Collection, ByVal v)
    c.Add v
End Sub
Dim squares As Collection
Debug.Print squares Is Nothing
Set squares = Build(4)
Debug.Print squares.Count & " " & SumOf(squares)
AddTo squares, 100
Debug.Print SumOf(squares)
Debug.Print Build(3)(2)
