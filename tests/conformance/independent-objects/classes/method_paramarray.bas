Class Maths
    Public Function Sum(ParamArray nums()) As Long
        Dim i As Long
        For i = LBound(nums) To UBound(nums)
            Sum = Sum + nums(i)
        Next
    End Function
End Class
Dim m As New Maths, v
Debug.Print m.Sum(1, 2, 3)
Debug.Print m.Sum()
Set v = m
Debug.Print v.Sum(10, 20)
