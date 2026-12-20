Function Box(Optional width = 10, Optional height As Long = 5, Optional label As String, Optional extra)
  Box = width & "x" & height & "[" & label & "]" & IIf(IsMissing(extra), "", "+")
End Function
Debug.Print Box()
Debug.Print Box(1)
Debug.Print Box(1, 2)
Debug.Print Box(1, 2, "L")
Debug.Print Box(1, 2, "L", 0)
Debug.Print Box(, 2)
Debug.Print Box(, , "L")
Debug.Print Box(height:=7)
Debug.Print Box(label:="named", width:=3)
Debug.Print Box(4, label:="mixed")
Debug.Print Box(EXTRA:=1, Height:=2.5)
Sub Report(title, Optional ByVal times As Integer = 1, Optional sep = ", ")
  Dim i, line
  For i = 1 To times
    If i > 1 Then line = line & sep
    line = line & title
  Next
  Debug.Print line
End Sub
Report "a"
Report "b", 3
Report "c", 2, "-"
Report times:=2, title:="d"
Report "e", sep:="/", times:=3
Report "f", , "|"
Const Standard = 4
Function WithConst(Optional n = Standard * 2, Optional s = "x" & "y", Optional d = #1/2/2026#, Optional b = Not False)
  WithConst = n & s & d & b
End Function
Debug.Print WithConst()
