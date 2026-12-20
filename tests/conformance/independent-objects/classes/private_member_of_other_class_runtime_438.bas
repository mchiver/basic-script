Class Safe
    Private code As Long
    Public Function Check() As Long
        code = 7
        Check = code
    End Function
End Class
Class Thief
    Public Function Steal(ByVal s As Object) As Long
        Debug.Print "trying " & s.Check()
        Steal = s.code
    End Function
End Class
Dim t As New Thief
Debug.Print t.Steal(New Safe)
