Enum Size1
    Small1 = 2
    Large1 = 8
End Enum
Const Total = Small1 + Large1
Const Twice As Long = Size1.Large1 * 2
Dim a(Small1 To Large1) As Long
Debug.Print Total & " " & Twice
Debug.Print LBound(a) & " " & UBound(a)
