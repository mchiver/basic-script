Dim g As IGreeter
Set g = New Polite
Debug.Print g.Greet("Ann")
Class Polite
    Implements IGreeter
    Public Function Greet(ByVal who As String) As String
        Greet = "Good day, " & who
    End Function
End Class
Public Interface IGreeter
    Function Greet(ByVal who As String) As String
End Interface
