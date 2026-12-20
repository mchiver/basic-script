Sub Fill(Optional v, Optional n As Long)
  Debug.Print IsMissing(v);
  If IsMissing(v) Then v = "filled"
  n = n + 1
  Debug.Print IsMissing(v); v; n
End Sub
Fill
Fill "given", 5
Dim a, b As Long
Fill a, b
Debug.Print IsEmpty(a); b
