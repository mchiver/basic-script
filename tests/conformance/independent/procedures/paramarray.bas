Function Total(ParamArray nums())
  Dim n
  Total = 0
  For Each n In nums
    Total = Total + n
  Next
End Function
Sub Report(label, ParamArray rest())
  Debug.Print label; ":"; UBound(rest) - LBound(rest) + 1; ":"; Join(rest, "|")
End Sub
Debug.Print Total(1, 2, 3); Total(10); Total()
Report "none"
Report "one", "a"
Report "three", "a", 2, True
