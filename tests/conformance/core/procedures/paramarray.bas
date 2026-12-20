Function Sum(ParamArray values())
  Dim v
  For Each v In values
    Sum = Sum + v
  Next
End Function
Function Describe(first, ParamArray rest())
  Describe = first & ":" & (UBound(rest) - LBound(rest) + 1) & ":" & LBound(rest)
  If UBound(rest) >= 0 Then Describe = Describe & ":" & rest(UBound(rest))
End Function
Sub Show(ParamArray items())
  Dim i
  For i = 0 To UBound(items)
    Debug.Print TypeName(items(i)); " ";
  Next
  Debug.Print "("; UBound(items) + 1; ")"
End Sub
Debug.Print Sum(); Sum(5); Sum(1, 2, 3); Sum(1.5, "2.5", True)
Debug.Print Describe("a"); " "; Describe("b", 1); " "; Describe("c", 1, "two", 3)
Show
Show 1, "a", 2.5, True, Null, Array(1), #1/1/2026#, Nothing
Show , 2
