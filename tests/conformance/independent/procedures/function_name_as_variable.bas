Function SumTo(n)
  Dim i
  SumTo = 0
  For i = 1 To n
    SumTo = SumTo + i
  Next
End Function
Function Build()
  Build = "a"
  Build = Build & "b"
  Build = Build & Len(Build)
End Function
Debug.Print SumTo(4); SumTo(10)
Debug.Print Build()
