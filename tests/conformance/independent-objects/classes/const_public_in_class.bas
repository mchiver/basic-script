Class Limits
    Public Const Highest = 10
    Public Function Clamp(ByVal n As Long) As Long
        If n > Highest Then Clamp = Highest Else Clamp = n
    End Function
End Class
Dim m As Limits
Set m = New Limits
Debug.Print m.Clamp(50)
Debug.Print m.Clamp(7)
Debug.Print m.Highest
