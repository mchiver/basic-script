Class Divider
    Public Function Divide(ByVal a As Long, ByVal b As Long) As Long
        Divide = a \ b
    End Function
End Class
Dim d As New Divider
Debug.Print d.Divide(9, 3)
Debug.Print d.Divide(9, 0)
Debug.Print "not reached"
