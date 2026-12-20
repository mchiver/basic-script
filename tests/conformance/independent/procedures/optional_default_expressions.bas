Const Base = 10
Sub Show(Optional a = -1, Optional b = "x" & "y", Optional c = True, Optional d = Base * 2 + 1, Optional e As Date = #1/5/2026#)
  Debug.Print a; "/"; b; "/"; c; "/"; d; "/"; e
End Sub
Show
Show 0, "", False, 0, #12/14/2026#
