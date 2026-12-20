Class A1
    Public Items As New Collection
    Public Sub New()
        Items.Add "a"
        Debug.Print "A new sees " & Describe()
    End Sub
    Public Overridable Function Describe() As String
        Describe = "A"
    End Function
End Class
Class B1
    Inherits A1
    Public Extra As New Collection
    Public Level As Long
    Public Sub New()
        Extra.Add "b"
        Level = 2
    End Sub
    Public Overrides Function Describe() As String
        Describe = "B with " & Extra.Count & " extra, level " & Level
    End Function
End Class
Dim b As B1
Set b = New B1
Debug.Print b.Items.Count & " " & b.Describe()
