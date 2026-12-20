Class Box
    Public Left As Long
    Public Width As Long
    Public Name As String
    Public Count As Long
    Public Function Right() As Long
        Right = Left + Width
    End Function
    Public Function Len() As Long
        Len = Width
    End Function
    Public Property Get Now() As String
        Now = "today"
    End Property
    Public Function Describe() As String
        Describe = Name & " " & Left & ".." & Right() & " len " & Len() & " " & Now
    End Function
End Class
Dim b As New Box
b.Left = 2
b.Width = 5
b.Name = "box"
b.Count = b.Count + 1
Debug.Print b.Describe()
Debug.Print b.Right() & " " & b.Len() & " " & b.Now & " " & b.Count
Debug.Print Left("hello", 2) & Right("hello", 1) & Len("abc")
