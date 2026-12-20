Sub Show(ByVal n As Integer, ByVal s As String, ByVal b As Boolean)
  Debug.Print n; "/"; s; "/"; b; "/"; TypeName(s)
End Sub
Show 2.5, 42, 7
Show "3", True, 0
