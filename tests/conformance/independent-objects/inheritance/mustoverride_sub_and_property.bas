MustInherit Class Report
    Public MustOverride Property Get Heading() As String
    Public MustOverride Sub Body(ByVal indent As String)
    Public Sub Render()
        Debug.Print "== " & Heading & " =="
        Body "  "
    End Sub
End Class
Class Sales
    Inherits Report
    Public Overrides Property Get Heading() As String
        Heading = "Sales"
    End Property
    Public Overrides Sub Body(ByVal indent As String)
        Debug.Print indent & "total 10"
    End Sub
End Class
Dim r As Report
Set r = New Sales
r.Render
