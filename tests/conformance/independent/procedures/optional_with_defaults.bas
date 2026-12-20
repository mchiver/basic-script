Sub Show(a, Optional b = 10, Optional c As String = "dflt")
  Debug.Print a; "/"; b; "/"; c
End Sub
Show 1
Show 1, 2
Show 1, 2, "three"
Show 1, , "three"
Function Scale(x, Optional factor As Double = 2.5)
  Scale = x * factor
End Function
Debug.Print Scale(2); Scale(2, 3)
