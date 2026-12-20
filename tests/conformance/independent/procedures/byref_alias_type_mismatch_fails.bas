Sub SetTo(target, ByVal value)
  target = value
End Sub
Dim n As Long
SetTo n, "12"
Debug.Print n
SetTo n, "twelve"
Debug.Print "not reached"
