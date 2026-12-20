Sub Show(count, text, Optional extra = "none")
  Debug.Print count; "/"; text; "/"; extra
End Sub
Function Diff(a, b)
  Diff = a - b
End Function
Show count:=3, text:="x"
Show text:="y", count:=4
Show 5, text:="z"
Show 6, "w", extra:="more"
Show extra:="e", text:="t", count:=7
Debug.Print Diff(b:=1, a:=10)
Call Show(count:=8, text:="c")
