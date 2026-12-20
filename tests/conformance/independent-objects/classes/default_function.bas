Class Doubler
    Public Default Function Apply(ByVal n As Long) As Long
        Apply = n * 2
    End Function
End Class
Dim d As Doubler
Set d = New Doubler
Debug.Print d(21)
Debug.Print d.Apply(4)
Debug.Print d(d(1))
