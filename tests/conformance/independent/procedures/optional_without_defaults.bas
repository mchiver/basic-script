Sub Show(Optional n As Integer, Optional s As String, Optional b As Boolean, Optional v)
  Debug.Print n; "[" & s & "]"; b; IsMissing(v); IsMissing(n)
End Sub
Show
Show 5
Show 5, "x", True, 0
