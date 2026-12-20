Class Table
    Private names(5) As String
    Public Property Get Entry(ByVal i As Long) As String
        Entry = names(i)
    End Property
    Public Property Let Entry(ByVal i As Long, ByVal value As String)
        names(i) = UCase(value)
    End Property
End Class
Dim t
Set t = New Table
t.Entry(2) = "two"
t.Entry(5) = "five"
Debug.Print t.Entry(2) & t.Entry(3) & t.Entry(5)
