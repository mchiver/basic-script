Sub SetTo(target, ByVal value)
  target = value
End Sub
Dim i As Integer
SetTo i, 30000
Debug.Print i
SetTo i, 40000
Debug.Print "not reached"
