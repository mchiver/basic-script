Dim counter As Integer
Public total As Long
Private label As String
Sub Bump()
  counter = counter + 1
  total = total + 100
  label = label & "x"
End Sub
Bump
Bump
Debug.Print counter; "/"; total; "/"; label
counter = 10
Bump
Debug.Print counter
