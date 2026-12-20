' a class with comments, blank lines and continuation lines
Class Layout ' trailing comment on the Class line

    ' a comment between members
    Public A As Long ' trailing comment
    Rem an old-style comment

    Public Function Sum(ByVal x As Long, _
                        ByVal y As Long) As Long ' continued signature
        Sum = x + y : A = A + 1 ' two statements
    End Function ' trailing

    Public Property Get Twice() As Long : Twice = A * 2 : End Property
End Class ' end
Dim l As New Layout
Debug.Print l.Sum(2, 3) & " " & l.Sum(1, 1) & " " & l.Twice
