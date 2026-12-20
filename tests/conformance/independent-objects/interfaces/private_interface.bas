Private Interface IGreeter
    Function Greet() As String
End Interface
Class Polite
    Implements IGreeter
    Public Function Greet() As String
        Greet = "Good day"
    End Function
End Class
Dim g As IGreeter
Set g = New Polite
Debug.Print g.Greet()
