Class Record
    Public Id As Long, Title As String, Done As Boolean, Due As Date, Extra, Owner As Object
    Public Price As Currency
    Dim internal As Integer
    Private notes(1 To 3) As String
    Public Sub Note(ByVal i As Long, ByVal text As String)
        notes(i) = text
        internal = internal + 1
    End Sub
    Public Function Summary() As String
        Summary = Join(notes, "|") & " (" & internal & ")"
    End Function
End Class

Dim r As New Record, s As New Record
Debug.Print r.Id; "["; r.Title; "]"; r.Done; IsEmpty(r.Extra); r.Owner Is Nothing; r.Price
r.Id = 7.5 : r.Title = 42 : r.Done = "true" : r.Price = 9.99999
Debug.Print r.Id; r.Title; r.Done; r.Price
r.Note 1, "a" : r.Note 3, "c"
s.Note 2, "b"
Debug.Print r.Summary(); " / "; s.Summary()
