Private Sub Hidden()
  Debug.Print "hidden"
End Sub
Public Sub Visible()
  Debug.Print "visible"
  Hidden
End Sub
Private Function Secret() As Integer
  Secret = 42
End Function
Public Function Reveal()
  Reveal = Secret() + 1
End Function
Visible
Debug.Print Reveal()
