Sub Dive(n)
  If n = 50 Then
    Debug.Print "bottom"
    End
  End If
  Dive n + 1
  Debug.Print "not reached"
End Sub
Dive 1
Debug.Print "not reached"
