Dim calls
Sub Forever()
  calls = calls + 1
  Forever
End Sub
Debug.Print "start"
Forever
Debug.Print "not reached"
