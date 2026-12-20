Dim callCount As Long
Const Prefix = ">> "
Function Decorate(ByVal s As String) As String
    Decorate = Prefix & s
End Function
Class Logger
    Public Sub Note(ByVal s As String)
        callCount = callCount + 1
        Debug.Print Decorate(s) & " (" & callCount & ")"
    End Sub
End Class
Dim a As Logger, b As Logger
Set a = New Logger
Set b = New Logger
a.Note "one"
b.Note "two"
a.Note "three"
Debug.Print callCount
