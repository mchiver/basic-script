Option Explicit
Sub T()
  If True Then
    Dim n As Integer
    n = 2.5
  End If
  Debug.Print n
  Dim i
  For i = 1 To 2
    Dim inner
    inner = inner + i
  Next
  Debug.Print inner
End Sub
T
