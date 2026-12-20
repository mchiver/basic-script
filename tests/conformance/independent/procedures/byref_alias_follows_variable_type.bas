Sub SetTo(target, ByVal value)
  target = value
  Debug.Print "inside: "; target
End Sub
Dim i As Integer, s As String, b As Boolean
SetTo i, 2.5
SetTo i, 3.5
SetTo i, "7"
SetTo s, 12
SetTo b, 5
Debug.Print i; s; b; TypeName(s)
