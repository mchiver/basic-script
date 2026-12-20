Class Builder
    Private buf As String
    Public Function Append(ByVal s As String) As Builder
        buf = buf & s
        Set Append = Me
    End Function
    Public Function Result() As String
        Result = buf
    End Function
End Class
Dim b As Builder
Set b = New Builder
Debug.Print b.Append("a").Append("b").Append("c").Result()
Debug.Print b.Append("d") Is b
Debug.Print b.Result()
