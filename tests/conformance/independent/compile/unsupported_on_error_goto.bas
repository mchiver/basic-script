Debug.Print "never printed"
Sub Risky()
  On Error GoTo Handler
  Debug.Print 1 / 0
End Sub
Debug.Print "never printed either"
