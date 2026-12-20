Class Bell
    Public Title As String
    Public Event Ring()
    Public Sub Press()
        Debug.Print "press " & Title
        RaiseEvent Ring
    End Sub
End Class
Dim WithEvents b As Bell
Sub b_Ring()
    Debug.Print "heard " & b.Title
End Sub
Dim one As Bell, two As Bell
Set one = New Bell
one.Title = "one"
Set two = New Bell
two.Title = "two"
Set b = one
one.Press
two.Press
Set b = two
one.Press
two.Press
Set b = Nothing
one.Press
two.Press
