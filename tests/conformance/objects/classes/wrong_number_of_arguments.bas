Class Greeter
    Public Function Greet(ByVal name As String) As String
        Greet = "Hello, " & name
    End Function
End Class

Dim g As New Greeter
Debug.Print g.Greet("Ann")
Debug.Print g.Greet("Ann", "Bob")
