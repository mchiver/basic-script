Dim total
Function Twice(ByVal n)
    Twice = n * 2
End Function

Class Counter
    Public Value As Long
    Public total
    Public Function Add(ByVal Value As Long) As Counter
        ' The parameter hides the field; Me reaches the field.
        Me.Value = Me.Value + Value
        total = Twice(Me.Value)
        Set Add = Me
    End Function
    Public Function Report() As String
        Report = Value & "/" & total & "/" & Label()
    End Function
    Private Function Label() As String
        Label = "counter"
    End Function
End Class

Dim c As New Counter
total = "module"
Debug.Print c.Add(2).Add(3).Report(); " "; total
