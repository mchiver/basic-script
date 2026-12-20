Function Level3(x)
  Level3 = 10 \ x
End Function
Function Level2(x)
  Level2 = Level3(x - 1) + 1
End Function
Function Level1(x)
  Dim i
  For i = x To 0 Step -1
    Debug.Print Level2(i)
  Next
End Function
Level1 3
