Class Parser1
    Public Failures As Long
    Public Function ToNumber(ByVal s As String) As Double
        On Error GoTo Bad
        ToNumber = CDbl(s)
        Exit Function
Bad:
        Failures = Failures + 1
        ToNumber = 0
    End Function
    Public Sub Quiet()
        On Error Resume Next
        Err.Raise 5
        Failures = Failures + 100
    End Sub
End Class
Dim p As New Parser1
Debug.Print p.ToNumber("2.5") + p.ToNumber("oops") + p.ToNumber("1")
p.Quiet
Debug.Print p.Failures
