Class Safe
    Private code As Long
End Class
Class Thief
    Public Function Steal(ByVal s As Safe) As Long
        Steal = s.code
    End Function
End Class
Debug.Print "never printed"
