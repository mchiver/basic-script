Dim i
Sub Inner()
  Dim i
  For i = 1 To 3
  Next
End Sub
Sub UsesModuleI()
  For i = 10 To 12
  Next
End Sub
Dim trace
For i = 1 To 3
  Inner
  trace = trace & i
Next
Debug.Print trace; i
For i = 1 To 3
  trace = trace & "."
  If i = 1 Then UsesModuleI
Next
Debug.Print trace; i
