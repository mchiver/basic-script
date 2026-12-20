Function SumTo(ByVal n As Long) As Long
    Dim i As Long
Top:
    If i >= n Then GoTo Bottom
    i = i + 1
    SumTo = SumTo + i
    GoTo Top
Bottom:
End Function
Debug.Print SumTo(10)
Debug.Print SumTo(0)
