Function SumAll(values() As Integer) As Long
  Dim i
  For i = LBound(values) To UBound(values)
    SumAll = SumAll + values(i)
  Next
End Function
Sub Doubler(values() As Integer)
  Dim i
  For i = LBound(values) To UBound(values)
    values(i) = values(i) * 2
  Next
End Sub
Dim nums(1 To 3) As Integer
nums(1) = 1 : nums(2) = 2 : nums(3) = 3
Debug.Print SumAll(nums)
Doubler nums
Debug.Print SumAll(nums); nums(3)
